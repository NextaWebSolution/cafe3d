<?php
/**
 * Reservation endpoint.
 *
 * GET   returns a signed timestamp. The form sends it back, which gives the
 *       minimum fill-time check something the browser cannot forge.
 * POST  validates the booking again on the server, applies the honeypot,
 *       fill-time and per-IP rate limit checks, appends the booking to a CSV
 *       and emails it by authenticated SMTP.
 *
 * The config file, the CSV and the rate-limit files live in a folder named
 * "cafe-private" OUTSIDE the web root. See DEPLOY.md.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond($code, array $body)
{
    http_response_code($code);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Walks up from this file until it finds cafe-private/config.php, so the same
 * build works from a domain root, a subdomain or a subfolder. Folders inside
 * the web root are skipped on purpose.
 */
function find_private_dir()
{
    $env = getenv('CAFE_PRIVATE_DIR');
    if ($env && is_file(rtrim($env, '/\\') . '/config.php')) {
        return rtrim($env, '/\\');
    }
    $docroot = isset($_SERVER['DOCUMENT_ROOT']) ? realpath($_SERVER['DOCUMENT_ROOT']) : false;
    $dir = __DIR__;
    for ($i = 0; $i < 10; $i++) {
        $parent = dirname($dir);
        if ($parent === $dir) {
            break;
        }
        $dir = $parent;
        $candidate = $dir . DIRECTORY_SEPARATOR . 'cafe-private';
        if (!is_file($candidate . '/config.php')) {
            continue;
        }
        $real = realpath($candidate);
        if ($docroot && $real && strpos($real . DIRECTORY_SEPARATOR, $docroot . DIRECTORY_SEPARATOR) === 0) {
            continue; // inside the web root: not allowed
        }
        return $real ? $real : $candidate;
    }
    return null;
}

function clean_line($value, $max)
{
    $value = is_string($value) ? $value : '';
    $value = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $value);
    $value = trim(preg_replace('/\s+/u', ' ', (string) $value));
    return function_exists('mb_substr') ? mb_substr($value, 0, $max, 'UTF-8') : substr($value, 0, $max);
}

function clean_text($value, $max)
{
    $value = is_string($value) ? $value : '';
    $value = str_replace(array("\r\n", "\r"), "\n", $value);
    $value = trim(preg_replace('/[\x00-\x09\x0B-\x1F\x7F]+/u', ' ', $value));
    return function_exists('mb_substr') ? mb_substr($value, 0, $max, 'UTF-8') : substr($value, 0, $max);
}

function text_length($value)
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

/** Stops a spreadsheet from treating a cell as a formula. */
function csv_cell($value)
{
    $value = (string) $value;
    return preg_match('/^[=+\-@\t]/', $value) ? "'" . $value : $value;
}

function client_ip()
{
    return isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '0.0.0.0';
}

/** Simple per-IP limit: at most $max accepted requests in $window seconds. */
function rate_limit_ok($private, $ip, $max, $window)
{
    $dir = $private . '/ratelimit';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
        return true; // cannot store state: do not block real guests
    }
    $file = $dir . '/' . hash('sha256', $ip) . '.json';
    $handle = @fopen($file, 'c+');
    if (!$handle) {
        return true;
    }
    flock($handle, LOCK_EX);
    $raw = stream_get_contents($handle);
    $hits = json_decode($raw ? $raw : '[]', true);
    if (!is_array($hits)) {
        $hits = array();
    }
    $now = time();
    $recent = array();
    foreach ($hits as $t) {
        if (is_int($t) && $now - $t < $window) {
            $recent[] = $t;
        }
    }
    $ok = count($recent) < $max;
    if ($ok) {
        $recent[] = $now;
    }
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, json_encode($recent));
    fflush($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
    // Occasionally clear out old files.
    if (mt_rand(1, 50) === 1) {
        foreach ((array) glob($dir . '/*.json') as $old) {
            if (@filemtime($old) < $now - $window * 2) {
                @unlink($old);
            }
        }
    }
    return $ok;
}

/* ------------------------------------------------------------------ */

$private = find_private_dir();
if (!$private) {
    error_log('reserve.php: cafe-private/config.php not found outside the web root');
    respond(500, array('ok' => false, 'error' => 'not_configured', 'message' => 'Reservations are not set up yet. Please call us.'));
}
$config = require $private . '/config.php';
if (!is_array($config) || empty($config['secret']) || strpos((string) $config['secret'], 'CHANGE-ME') !== false) {
    error_log('reserve.php: config.php is missing a secret');
    respond(500, array('ok' => false, 'error' => 'not_configured', 'message' => 'Reservations are not set up yet. Please call us.'));
}
$secret = (string) $config['secret'];
$minFill = isset($config['min_fill_seconds']) ? (int) $config['min_fill_seconds'] : 4;
$maxAge = isset($config['max_token_age']) ? (int) $config['max_token_age'] : 7200;
$maxGuests = isset($config['max_guests']) ? (int) $config['max_guests'] : 12;
$maxDays = isset($config['max_days_ahead']) ? (int) $config['max_days_ahead'] : 90;
if (!empty($config['timezone'])) {
    @date_default_timezone_set($config['timezone']);
}

$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';

if ($method === 'GET') {
    $ts = time();
    respond(200, array('ok' => true, 'ts' => $ts, 'sig' => hash_hmac('sha256', (string) $ts, $secret)));
}
if ($method !== 'POST') {
    header('Allow: GET, POST');
    respond(405, array('ok' => false, 'error' => 'method'));
}

$raw = file_get_contents('php://input', false, null, 0, 20000);
$input = json_decode((string) $raw, true);
if (!is_array($input)) {
    $input = $_POST;
}
if (!is_array($input) || !$input) {
    respond(400, array('ok' => false, 'error' => 'bad_request', 'message' => 'The request could not be read.'));
}

// Honeypot: a field real guests never see. Bots get a quiet "ok" and nothing is sent.
if (!empty($input['website'])) {
    respond(200, array('ok' => true));
}

// Minimum fill time, checked against the timestamp this server signed.
$ts = isset($input['ts']) ? (int) $input['ts'] : 0;
$sig = isset($input['sig']) && is_string($input['sig']) ? $input['sig'] : '';
if (!$ts || !hash_equals(hash_hmac('sha256', (string) $ts, $secret), $sig)) {
    respond(422, array('ok' => false, 'error' => 'token', 'message' => 'Please reload the page and try again.'));
}
$age = time() - $ts;
if ($age > $maxAge) {
    respond(422, array('ok' => false, 'error' => 'expired', 'message' => 'The form was open for a long time. Please send it again.'));
}
if ($age < $minFill) {
    respond(422, array('ok' => false, 'error' => 'too_fast', 'message' => 'That was very quick. Please wait a moment and send it again.'));
}

// Server-side validation: the same rules as the browser.
$name = clean_line(isset($input['name']) ? $input['name'] : '', 80);
$phone = clean_line(isset($input['phone']) ? $input['phone'] : '', 20);
$date = clean_line(isset($input['date']) ? $input['date'] : '', 10);
$time = clean_line(isset($input['time']) ? $input['time'] : '', 5);
$guestsRaw = isset($input['guests']) ? $input['guests'] : '';
$note = clean_text(isset($input['note']) ? $input['note'] : '', 500);

$errors = array();
if (text_length($name) < 2) {
    $errors['name'] = 'Enter your name.';
}
if (!preg_match('/^[+\d][\d\s().-]{6,19}$/', $phone) || strlen(preg_replace('/\D/', '', $phone)) < 7) {
    $errors['phone'] = 'Enter a phone number with at least 7 digits.';
}
$day = DateTime::createFromFormat('!Y-m-d', $date);
if (!$day || $day->format('Y-m-d') !== $date) {
    $errors['date'] = 'Choose a date.';
} else {
    $today = new DateTime('today');
    $yesterday = clone $today;
    $yesterday->modify('-1 day'); // allow for guests in time zones ahead of the server
    $last = clone $today;
    $last->modify('+' . ($maxDays + 1) . ' days');
    if ($day < $yesterday) {
        $errors['date'] = 'Choose today or a later date.';
    } elseif ($day > $last) {
        $errors['date'] = 'Choose a date within ' . $maxDays . ' days.';
    }
}
if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) {
    $errors['time'] = 'Choose a time.';
}
if (!is_numeric($guestsRaw) || (int) $guestsRaw != $guestsRaw || (int) $guestsRaw < 1 || (int) $guestsRaw > $maxGuests) {
    $errors['guests'] = 'Guests must be 1 to ' . $maxGuests . '.';
}
$guests = (int) $guestsRaw;
if ($errors) {
    respond(422, array('ok' => false, 'error' => 'validation', 'fields' => $errors));
}

// Per-IP rate limit, counted only for requests that passed every check above.
$limit = isset($config['rate_limit']) && is_array($config['rate_limit']) ? $config['rate_limit'] : array();
$max = isset($limit['max']) ? (int) $limit['max'] : 5;
$window = isset($limit['window']) ? (int) $limit['window'] : 3600;
if (!rate_limit_ok($private, client_ip(), $max, $window)) {
    header('Retry-After: ' . $window);
    respond(429, array('ok' => false, 'error' => 'rate_limit', 'message' => 'Too many requests from this connection. Please call us instead.'));
}

// Email by authenticated SMTP. PHPMailer is vendored in api/lib, no Composer needed.
require __DIR__ . '/lib/PHPMailer/src/Exception.php';
require __DIR__ . '/lib/PHPMailer/src/PHPMailer.php';
require __DIR__ . '/lib/PHPMailer/src/SMTP.php';

$siteName = isset($config['site_name']) ? (string) $config['site_name'] : 'Website';
$lines = array(
    'New table request from the website',
    '',
    'Name:    ' . $name,
    'Phone:   ' . $phone,
    'Date:    ' . $date,
    'Time:    ' . $time,
    'Guests:  ' . $guests,
    'Note:    ' . ($note !== '' ? $note : '-'),
    '',
    'Sent ' . date('Y-m-d H:i T') . '. Reply by phone to confirm.',
);

$mailed = false;
$mailError = '';
try {
    $smtp = isset($config['smtp']) && is_array($config['smtp']) ? $config['smtp'] : array();
    $mail = new PHPMailer\PHPMailer\PHPMailer(true);
    $mail->isSMTP();
    $mail->Host = (string) $smtp['host'];
    $mail->Port = (int) $smtp['port'];
    $mail->SMTPAuth = true;
    $mail->Username = (string) $smtp['username'];
    $mail->Password = (string) $smtp['password'];
    $secure = isset($smtp['secure']) ? strtolower((string) $smtp['secure']) : 'ssl';
    if ($secure === 'ssl') {
        $mail->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_SMTPS;
    } elseif ($secure === 'tls') {
        $mail->SMTPSecure = PHPMailer\PHPMailer\PHPMailer::ENCRYPTION_STARTTLS;
    } else {
        $mail->SMTPSecure = '';
        $mail->SMTPAutoTLS = false;
    }
    $mail->Timeout = isset($smtp['timeout']) ? (int) $smtp['timeout'] : 12;
    $mail->CharSet = 'UTF-8';
    $mail->setFrom((string) $config['from_email'], isset($config['from_name']) ? (string) $config['from_name'] : $siteName);
    $mail->addAddress((string) $config['to_email'], isset($config['to_name']) ? (string) $config['to_name'] : '');
    $mail->Subject = 'Table request: ' . $date . ' ' . $time . ', ' . $guests . ' guests, ' . $name;
    $mail->Body = implode("\n", $lines);
    $mail->send();
    $mailed = true;
} catch (Exception $e) {
    $mailError = $e->getMessage();
} catch (Throwable $e) {
    $mailError = $e->getMessage();
}

// Append every booking to the CSV, whether or not the email went out.
$csv = $private . '/bookings.csv';
$isNew = !is_file($csv) || filesize($csv) === 0;
$handle = @fopen($csv, 'a');
$saved = false;
if ($handle) {
    flock($handle, LOCK_EX);
    if ($isNew) {
        fputcsv($handle, array('created_at', 'name', 'phone', 'date', 'time', 'guests', 'note', 'email_sent'), ',', '"', '\\');
    }
    $saved = fputcsv(
        $handle,
        array(date('c'), csv_cell($name), csv_cell($phone), $date, $time, $guests, csv_cell(str_replace("\n", ' / ', $note)), $mailed ? 'yes' : 'no'),
        ',',
        '"',
        '\\'
    ) !== false;
    fflush($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
}

if (!$mailed) {
    error_log('reserve.php: email failed: ' . $mailError);
    @file_put_contents($private . '/error.log', date('c') . ' email failed: ' . $mailError . "\n", FILE_APPEND | LOCK_EX);
    respond(502, array('ok' => false, 'error' => 'mail', 'saved' => $saved, 'message' => 'We could not send your request just now. Please call us or use WhatsApp.'));
}

respond(200, array('ok' => true));
