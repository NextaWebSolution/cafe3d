<?php
/**
 * Copy this file to a folder named "cafe-private" that sits OUTSIDE the web root,
 * rename it to config.php and fill it in. Example on cPanel:
 *
 *   /home/USERNAME/cafe-private/config.php     <- here
 *   /home/USERNAME/public_html/                <- the site
 *
 * reserve.php also writes bookings.csv, error.log and its rate-limit files there.
 * Never put real credentials in a file inside public_html.
 */
return array(
    // Where bookings are sent.
    'to_email' => 'reservations@example.com',
    'to_name' => 'Reservations',

    // The mailbox that sends them. Create it in cPanel under Email Accounts.
    'from_email' => 'website@example.com',
    'from_name' => 'Website',
    'smtp' => array(
        'host' => 'mail.example.com',
        'port' => 465,
        'secure' => 'ssl', // 'ssl' for port 465, 'tls' for port 587
        'username' => 'website@example.com',
        'password' => 'CHANGE-ME',
        'timeout' => 12,
    ),

    // Any long random string. It signs the form's timestamp.
    'secret' => 'CHANGE-ME-to-a-long-random-string',

    'site_name' => 'Cafe',
    'timezone' => 'UTC',          // e.g. 'Europe/London'. Used for the date check and the CSV.
    'min_fill_seconds' => 4,      // a form sent faster than this is treated as a bot
    'max_token_age' => 7200,
    'max_guests' => 12,
    'max_days_ahead' => 90,
    'rate_limit' => array('max' => 5, 'window' => 3600), // 5 bookings per IP per hour
);
