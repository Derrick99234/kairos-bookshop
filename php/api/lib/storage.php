<?php
declare(strict_types=1);

/*
 * Uploaded files live under config('upload_dir') (outside public_html):
 *
 *   public/covers, public/blog, public/audio  -> served to anyone at /files/<folder>/<name>
 *   private/pdf                               -> admins only at /files/private/pdf/<name>;
 *                                                buyers get them through /api/download/<orderItemId>
 *
 * The database stores the /files/... address, never the disk path, so the folder can move.
 * Same layout and addresses as the earlier Node version.
 */

const IMAGE_TYPES = ['.jpg' => 'image/jpeg', '.jpeg' => 'image/jpeg', '.png' => 'image/png', '.webp' => 'image/webp', '.gif' => 'image/gif', '.avif' => 'image/avif'];
const AUDIO_TYPES = ['.mp3' => 'audio/mpeg', '.m4a' => 'audio/mp4', '.aac' => 'audio/aac', '.wav' => 'audio/wav', '.ogg' => 'audio/ogg'];
const PDF_TYPES = ['.pdf' => 'application/pdf'];

// SVG and HTML are left out on purpose: served from our own domain they could run scripts.
const UPLOAD_KINDS = [
    'cover' => ['url' => 'covers', 'disk' => 'public/covers', 'types' => IMAGE_TYPES],
    'blog' => ['url' => 'blog', 'disk' => 'public/blog', 'types' => IMAGE_TYPES],
    'audio' => ['url' => 'audio', 'disk' => 'public/audio', 'types' => AUDIO_TYPES],
    'pdf' => ['url' => 'private/pdf', 'disk' => 'private/pdf', 'types' => PDF_TYPES],
];

const SAFE_FILE_NAME = '/^[A-Za-z0-9][A-Za-z0-9._-]*$/';

function upload_root(): string
{
    $dir = (string) config('upload_dir', '');
    if ($dir === '') err('Server not configured: set upload_dir in api/lib/config.php', 500);
    return rtrim(str_replace('\\', '/', $dir), '/');
}

/** The extension to save under (from the file name, else the browser's type), or null if not allowed for this kind. */
function upload_extension(string $kind, string $originalName, string $mime): ?string
{
    $types = UPLOAD_KINDS[$kind]['types'];
    $ext = strtolower('.' . pathinfo($originalName, PATHINFO_EXTENSION));
    if (isset($types[$ext])) return $ext;
    $mime = strtolower(trim(explode(';', $mime)[0]));
    $fromMime = array_search($mime, $types, true);
    return $fromMime === false ? null : $fromMime;
}

function new_file_name(string $ext): string
{
    return ((int) (microtime(true) * 1000)) . '-' . substr(bin2hex(random_bytes(4)), 0, 6) . $ext;
}

/** Moves an uploaded temp file into place and returns the address to store in the database. */
function save_upload(string $tmpPath, string $kind, string $fileName): string
{
    if (!preg_match(SAFE_FILE_NAME, $fileName)) throw new RuntimeException("Unsafe file name: $fileName");
    $dir = upload_root() . '/' . UPLOAD_KINDS[$kind]['disk'];
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) throw new RuntimeException("Cannot create $dir");
    if (!move_uploaded_file($tmpPath, "$dir/$fileName")) throw new RuntimeException('Could not save the uploaded file');
    return '/files/' . UPLOAD_KINDS[$kind]['url'] . '/' . $fileName;
}

/**
 * Maps the parts after /files/ to a file on disk:
 * ['path' => …, 'private' => bool, 'type' => mime] or null when it isn't a valid upload address.
 */
function resolve_stored_file(string $rest): ?array
{
    $segments = explode('/', $rest);
    $name = array_pop($segments);
    $folder = implode('/', $segments);
    foreach (UPLOAD_KINDS as $kind => $k) {
        if ($k['url'] !== $folder) continue;
        if (!preg_match(SAFE_FILE_NAME, (string) $name)) return null;
        $type = $k['types'][strtolower('.' . pathinfo($name, PATHINFO_EXTENSION))] ?? null;
        if (!$type) return null;
        return ['path' => upload_root() . '/' . $k['disk'] . '/' . $name, 'private' => $kind === 'pdf', 'type' => $type];
    }
    return null;
}

/** Same as resolve_stored_file, for a full address such as "/files/private/pdf/123.pdf". */
function resolve_stored_url(string $url): ?array
{
    return str_starts_with($url, '/files/') ? resolve_stored_file(substr($url, 7)) : null;
}

/** Sends a stored file and stops; with $downloadName the browser saves it instead of opening it. */
function send_file(array $file, ?string $downloadName = null): never
{
    if (!is_file($file['path'])) err('Not found', 404);

    header_remove('Cache-Control');
    header('Content-Type: ' . $file['type']);
    header('Content-Length: ' . filesize($file['path']));
    header('X-Content-Type-Options: nosniff');
    // Public names never change (each upload gets a new name), so browsers may keep them.
    header('Cache-Control: ' . ($file['private'] ? 'private, no-store' : 'public, max-age=31536000, immutable'));
    if ($downloadName !== null) {
        $ascii = str_replace(['"', '\\'], '', preg_replace('/[^\x20-\x7E]/', '_', $downloadName));
        header("Content-Disposition: attachment; filename=\"$ascii\"; filename*=UTF-8''" . rawurlencode($downloadName));
    }

    while (ob_get_level()) ob_end_clean(); // stream large PDFs instead of holding them in memory
    $fh = fopen($file['path'], 'rb');
    fpassthru($fh);
    fclose($fh);
    exit;
}
