# Deploying to the server (DirectAdmin, no SSH, no Node.js)

The site is plain files plus a PHP API (PHP 8.1 or newer). Everything is built on your own computer.

## On your computer

1. `npm run deploy` makes `deploy/kairos-site.zip` (the site and the API) and `deploy/1-tables.sql` (the empty tables).
2. First time only: `npm run make-admin -- --email you@example.com --name "Your Name"`.
   It shows a new admin password once, in your terminal, and writes `deploy/3-admin.sql`.

(`npm run export-data` copies data from an old Supabase database. It isn't needed for a fresh start.)

## On the server, first time

1. **Tables:** in phpMyAdmin, open database `kairos_shop`, go to Import, and import `1-tables.sql`.
   Then import `3-admin.sql`, and delete it from your computer.
2. **Files:** in File Manager, create an empty folder **outside** `public_html`, for example
   `/home/<your user>/kairos-uploads`. Covers, PDFs and audio you upload in the admin area are saved there.
3. **Site:** upload `kairos-site.zip` into the domain's `public_html` and extract it.
4. **Settings:** in `public_html/api/lib/`, copy `config.sample.php` to `config.php` and fill it in:
   - the database password
   - `upload_dir`: the full path of the folder from step 2
   - `secret`: a long random text
   - the email (SMTP), Paystack and Google keys

   `config.php` is never in the zip, so it is never overwritten.
5. **Google sign-in:** in Google Cloud Console, add `<app_url>/api/auth/callback/google` as a redirect URI.
6. **Check:**
   - Open the site and sign in.
   - Open a book.
   - Open `/sitemap.xml`.
   - Send a test email from Admin → Settings.

## Later updates

Run `npm run deploy` and upload and extract `kairos-site.zip` over `public_html`.
You don't need to touch the tables, the files or `config.php` again. If the database tables
change in a later update, the update will come with its own SQL file.
