<?php
declare(strict_types=1);

/*
 * Logins use a signed cookie (like the old NextAuth JWT): it holds the user id, an expiry and a
 * fingerprint of the password hash, signed with config('secret'). Nothing is stored on the server.
 * Changing a password changes the fingerprint, which logs out every other device.
 */

const AUTH_COOKIE = 'kairos_auth';
const AUTH_DAYS = 30;

function auth_secret(): string
{
    $s = (string) config('secret', '');
    if (strlen($s) < 32) err('Server not configured: set a secret of at least 32 characters in api/lib/config.php', 500);
    return $s;
}

function b64url(string $bin): string
{
    return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=');
}

function b64url_decode(string $s): string|false
{
    return base64_decode(strtr($s, '-_', '+/'), true);
}

/** Signs a small payload: "<data>.<signature>". Also used for the Google sign-in state. */
function sign(array $payload): string
{
    $data = b64url(json_encode($payload));
    return $data . '.' . b64url(hash_hmac('sha256', $data, auth_secret(), true));
}

/** The payload of a value made by sign(), or null if it was tampered with or has expired. */
function unsign(string $token): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 2) return null;
    [$data, $sig] = $parts;
    $expected = b64url(hash_hmac('sha256', $data, auth_secret(), true));
    if (!hash_equals($expected, $sig)) return null;
    $json = b64url_decode($data);
    $payload = $json === false ? null : json_decode($json, true);
    if (!is_array($payload) || ($payload['exp'] ?? 0) < time()) return null;
    return $payload;
}

function password_fingerprint(string $hash): string
{
    return substr(hash('sha256', $hash), 0, 16);
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'
        || str_starts_with((string) config('app_url'), 'https://');
}

function set_cookie(string $name, string $value, int $expires): void
{
    setcookie($name, $value, [
        'expires' => $expires,
        'path' => '/',
        'secure' => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

/** Logs the user in on this browser. */
function login_user(array $user): void
{
    $exp = time() + AUTH_DAYS * 86400;
    $token = sign(['uid' => $user['id'], 'pv' => password_fingerprint((string) $user['password']), 'exp' => $exp]);
    set_cookie(AUTH_COOKIE, $token, $exp);
    $_COOKIE[AUTH_COOKIE] = $token;
}

function logout_user(): void
{
    set_cookie(AUTH_COOKIE, '', time() - 3600);
    unset($_COOKIE[AUTH_COOKIE]);
}

/** The signed-in user (full row, including password hash) or null. */
function current_user(): ?array
{
    static $loaded = false, $user = null;
    if ($loaded) return $user;
    $loaded = true;

    $token = $_COOKIE[AUTH_COOKIE] ?? '';
    $payload = is_string($token) && $token !== '' ? unsign($token) : null;
    if (!$payload || !is_string($payload['uid'] ?? null)) return null;

    $row = one('SELECT * FROM `User` WHERE id = ?', [$payload['uid']]);
    if (!$row || !hash_equals(password_fingerprint((string) $row['password']), (string) ($payload['pv'] ?? ''))) {
        logout_user();
        return null;
    }

    // Keep active users signed in: renew the cookie when less than half its life is left.
    if ($payload['exp'] - time() < AUTH_DAYS * 86400 / 2) login_user($row);

    return $user = $row;
}

/** The signed-in user, or a 401 response. */
function require_user(): array
{
    return current_user() ?? err('Unauthorized', 401);
}

/** The signed-in admin, or a 403 response. */
function require_admin(): array
{
    $u = current_user();
    if (!$u || $u['role'] !== 'ADMIN') err('Forbidden', 403);
    return $u;
}

/** The user fields that are safe to send to the browser. */
function public_user(array $u): array
{
    return ['id' => $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'role' => $u['role'], 'image' => $u['image'] ?? ''];
}

function hash_password(string $plain): string
{
    return password_hash($plain, PASSWORD_BCRYPT, ['cost' => 12]);
}

/** Checks a password against a stored bcrypt hash (also the $2a$/$2b$ hashes made by the old Node app). */
function check_password(string $plain, string $hash): bool
{
    if ($hash === '') return false; // Google-only accounts have no password
    return password_verify($plain, $hash);
}

/** Only same-site paths such as "/account" are allowed as return addresses after sign-in. */
function safe_return_path(string $path, string $fallback = '/'): string
{
    return (str_starts_with($path, '/') && !str_starts_with($path, '//') && !str_contains($path, '\\')) ? $path : $fallback;
}
