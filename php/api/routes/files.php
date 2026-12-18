<?php
declare(strict_types=1);

/* Uploads (admin), serving uploaded files, and buyers' PDF downloads. */

const UPLOAD_ALLOWED_TEXT = [
    'cover' => 'an image (JPG, PNG, WebP, GIF or AVIF)',
    'blog' => 'an image (JPG, PNG, WebP, GIF or AVIF)',
    'audio' => 'an audio file (MP3, M4A, AAC, WAV or OGG)',
    'pdf' => 'a PDF',
];

route('POST', '/upload', function () {
    require_admin();

    $file = $_FILES['file'] ?? null;
    if (!$file || !is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        // An upload larger than post_max_size arrives with no file at all.
        if (empty($_FILES) && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) err('The file is too large for the server. Raise upload_max_filesize and post_max_size.', 413);
        err('No file provided');
    }
    if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) err('The file is too large for the server. Raise upload_max_filesize and post_max_size.', 413);
    if ($file['error'] !== UPLOAD_ERR_OK) err('Upload failed', 500);

    $type = is_string($_POST['type'] ?? null) && $_POST['type'] !== '' ? $_POST['type'] : 'cover';
    if (!isset(UPLOAD_KINDS[$type])) err('Unknown upload type');

    $ext = upload_extension($type, (string) $file['name'], (string) $file['type']);
    if (!$ext) err('This file must be ' . UPLOAD_ALLOWED_TEXT[$type] . '.');

    try {
        $url = save_upload((string) $file['tmp_name'], $type, new_file_name($ext));
    } catch (RuntimeException $e) {
        error_log('[kairos upload] ' . $e->getMessage());
        err('Upload failed', 500);
    }
    ok(['url' => $url, 'thumbnailUrl' => $url]);
});

// Covers, blog images and audio are public; PDFs are for admins (buyers use /api/download).
// Requests to /files/... reach this route through the site's root .htaccess.
route('GET', '/files/{rest*}', function (array $p) {
    $file = resolve_stored_file($p['rest']);
    if (!$file) err('Not found', 404);
    if ($file['private']) require_admin();
    send_file($file);
});

route('GET', '/download/{orderItemId}', function (array $p) {
    $item = one(
        'SELECT oi.*, o.userId AS orderUserId, o.email AS orderEmail, v.downloadUrl AS variantDownloadUrl
           FROM `OrderItem` oi
           JOIN `Order` o ON o.id = oi.orderId
           LEFT JOIN `BookVariant` v ON v.id = oi.variantId
          WHERE oi.id = ?',
        [$p['orderItemId']],
    );
    if (!$item) err('Order item not found', 404);

    $user = current_user();
    if (!$user) redirect(app_url('/signin?callbackUrl=' . rawurlencode('/api/download/' . $p['orderItemId'])), 307);

    $isOwner = $item['orderUserId'] === $user['id'];
    $isEmailMatch = strcasecmp((string) $item['orderEmail'], (string) $user['email']) === 0;
    if (!$isOwner && !$isEmailMatch) err('Forbidden', 403);
    if ($item['fulfillmentStatus'] !== 'DOWNLOADABLE') err('Not available for download', 403);

    // If the item lost its link to a format (e.g. the format was replaced), use the book's current file for the same format.
    $url = (string) ($item['variantDownloadUrl'] ?? '');
    if ($url === '') {
        $url = (string) (scalar('SELECT downloadUrl FROM `BookVariant` WHERE bookId = ? AND format = ?', [$item['bookId'], $item['format']]) ?? '');
    }
    if ($url === '') err('Download not available', 404);

    // Files on our own disk are sent directly, so the buyer never sees an address they could share.
    if (str_starts_with($url, '/files/')) {
        $file = resolve_stored_url($url);
        if (!$file) err('Download not available', 404);
        $title = trim(preg_replace('#[\\\\/:*?"<>|]+#', '', (string) $item['title'])) ?: 'book';
        send_file($file, $title . '.' . pathinfo($url, PATHINFO_EXTENSION));
    }

    // Older files still stored elsewhere (e.g. Google Drive) until they are moved.
    redirect($url, 307);
});
