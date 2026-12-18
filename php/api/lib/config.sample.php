<?php
/**
 * Copy this file to config.php (same folder) and fill it in. config.php is never committed.
 * The /api/lib folder is blocked from the web by .htaccess, so this file can't be downloaded.
 */
return [
    // Database (DirectAdmin → Databases)
    'db_host' => 'localhost',
    'db_name' => 'kairos_shop',
    'db_user' => 'kairos_shop',
    'db_pass' => '',

    // Public address of the site, no trailing slash
    'app_url' => 'https://app.kairosbookshop.org',

    // Long random text used to sign login cookies. Generate one at e.g. https://1password.com/password-generator
    // (64+ characters). Changing it logs everyone out.
    'secret' => '',

    // Folder for uploaded files. Put it OUTSIDE public_html so PDFs can't be downloaded directly,
    // e.g. /home/kairos/domains/app.kairosbookshop.org/uploads
    'upload_dir' => '',

    // Google sign-in (Google Cloud Console → Credentials). Redirect URI: <app_url>/api/auth/callback/google
    'google_client_id' => '',
    'google_client_secret' => '',

    // Paystack secret key (Paystack dashboard → Settings → API Keys)
    'paystack_secret_key' => '',

    // Email (SMTP). Can also be set in the admin settings page, which takes priority.
    'smtp_host' => '',
    'smtp_port' => 587,
    'smtp_user' => '',
    'smtp_pass' => '',
    'smtp_from' => 'Kairos Bookshop <noreply@kairosbookshop.org>',

    // Show error details in responses. Keep false on the live site.
    'debug' => false,
];
