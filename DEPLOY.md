# DEPLOY.md

How to put the site on cPanel shared hosting. The server needs Apache or LiteSpeed and PHP. It does not need Node.js.

## 1. Before you build

1. Fill in `src/data/site.json`: brand name, address, hours, phone, WhatsApp number, email, map link, Instagram, currency and the final site `url`.
2. Fill in `src/data/menu.json`: descriptions and prices. Remove `"draft": true` from each item when its text is final.
3. Put any real assets in `assets-source/` (see `ASSETS.md`).
4. Build:

   ```
   npm install
   npm run assets
   ```

   `npm run assets` rebuilds every asset and then runs the production build. If no asset changed, `npm run build` alone is enough. The result is the `dist/` folder.

5. To hide the placeholder labels on a public build, build with `VITE_PLACEHOLDER_LABELS=false npm run build`.

## 2. Upload the site

1. In cPanel open **File Manager** and go to `public_html` (or the folder of your subdomain or addon domain).
2. Click **Settings** (top right) and tick **Show Hidden Files (dotfiles)**. The site needs its `.htaccess`.
3. Zip the *contents* of `dist/` on your computer, upload the zip, select it and choose **Extract**. Delete the zip afterwards.
4. Check that these are now in the folder: `index.html`, `.htaccess`, `assets/`, `seq/`, `video/`, `api/`.

The build uses relative paths, so the same files work from the domain root, a subdomain, or a subfolder such as `public_html/cafe/`.

## 3. Set up reservations

The booking form posts to `api/reserve.php`. Its settings and its data live in a private folder **outside** the web root, so nobody can download them.

1. In File Manager go up one level, to `/home/USERNAME/`. Create a folder named `cafe-private`.
2. Copy `public_html/api/config.sample.php` into `cafe-private/` and rename it to `config.php`.
3. In cPanel open **Email Accounts** and create a mailbox for the website to send from, for example `website@yourdomain`. Note its password.
4. Edit `cafe-private/config.php`:

   | Setting | Value |
   |---|---|
   | `to_email` | Where bookings should arrive |
   | `from_email`, `smtp.username` | The mailbox you just created |
   | `smtp.password` | That mailbox's password |
   | `smtp.host` | Usually `mail.yourdomain`. cPanel shows it under **Connect Devices** for the mailbox |
   | `smtp.port`, `smtp.secure` | `465` with `'ssl'`, or `587` with `'tls'` |
   | `secret` | Any long random string |
   | `timezone` | Your time zone, for example `Europe/London` |

5. Set permissions: folder `cafe-private` to `700`, `config.php` to `600`.

The endpoint looks for `cafe-private/config.php` by walking up from its own folder, and it ignores any copy inside the web root. So the same setup works for a root, subdomain or subfolder install. If the folder must live somewhere else, set the environment variable `CAFE_PRIVATE_DIR` to its full path.

`reserve.php` writes three things into `cafe-private/`: `bookings.csv` (every booking), `error.log` (email failures) and a `ratelimit/` folder.

PHP 7.4 or newer is recommended. Change it under **MultiPHP Manager** if needed.

## 4. Test on the server

1. Open the site. Scroll the film to the end and back. Open the browser console: there should be no errors and no 404s.
2. Send a test booking. Check that the email arrives and that a line appears in `cafe-private/bookings.csv`.
3. Open `https://yourdomain/api/config.sample.php` and `https://yourdomain/api/lib/PHPMailer/src/PHPMailer.php`. Both must answer 403.
4. Check the cache headers (from a terminal, or the Network panel):

   ```
   curl -sI https://yourdomain/index.html | grep -i cache-control      # no-cache
   curl -sI https://yourdomain/seq/s4-espresso/poster.webp | grep -i cache-control   # max-age=31536000, immutable
   ```

## 5. Updating the site later

Build again and upload the new `dist/` contents over the old ones. `index.html` is never cached, script and style files have new hashed names, and every media URL carries a `?v=` stamp that changes when the file changes. Visitors get the new version on their next visit. If the host runs LiteSpeed Cache, purge it after an upload.

## 6. If something goes wrong

| Symptom | Likely cause and fix |
|---|---|
| The whole site shows "500 Internal Server Error" | Rename `.htaccess` to test. Every block is wrapped in `<IfModule>`, so this should not happen. If it does, the host blocks `<FilesMatch>` or `SetEnvIf` in `.htaccess`: ask them to allow `FileInfo` and `AuthConfig` overrides |
| The form says "Reservations are not set up yet" | `cafe-private/config.php` was not found outside the web root, or `secret` still contains `CHANGE-ME` |
| The form says it could not send | SMTP settings are wrong. The reason is in `cafe-private/error.log`. The booking is still saved in `bookings.csv` |
| The form says "Too many requests" | The rate limit (5 per hour per IP by default). Raise `rate_limit` in `config.php`, or delete the files in `cafe-private/ratelimit/` |
| Video or 3D models do not load | The MIME types in `.htaccess` were not applied. Check that `.htaccess` was uploaded |
| Old film frames after replacing footage | Run `npm run assets` again so the `?v=` stamps change, then upload |
