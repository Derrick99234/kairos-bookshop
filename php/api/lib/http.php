<?php
declare(strict_types=1);

/** Sends JSON and stops. Same shape as the old Next.js routes: the data itself, or { error }. */
function json_out(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    exit;
}

function ok(mixed $data, int $status = 200): never
{
    json_out($data, $status);
}

function err(string $message, int $status = 400): never
{
    json_out(['error' => $message], $status);
}

/** The JSON request body as an array ([] when empty or not JSON). */
function body(): array
{
    static $body = null;
    if ($body === null) {
        $raw = file_get_contents('php://input') ?: '';
        $decoded = $raw === '' ? [] : json_decode($raw, true);
        $body = is_array($decoded) ? $decoded : [];
    }
    return $body;
}

/** A query-string value as a trimmed string ('' when missing). */
function query(string $key, string $default = ''): string
{
    $v = $_GET[$key] ?? $default;
    return is_string($v) ? trim($v) : $default;
}

function redirect(string $url, int $status = 302): never
{
    header('Location: ' . $url, true, $status);
    exit;
}

/** Absolute URL on this site for a path such as "/signin". */
function app_url(string $path = ''): string
{
    return rtrim((string) config('app_url'), '/') . $path;
}

/**
 * Calls another service (Google, Paystack) and decodes its JSON reply.
 * Returns [status code, decoded body or null].
 */
function http_json(string $method, string $url, array $headers = [], array|string|null $body = null): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_HTTPHEADER => array_merge(['Accept: application/json'], $headers),
    ]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, is_array($body) ? http_build_query($body) : $body);
    $raw = curl_exec($ch);
    if ($raw === false) {
        $e = curl_error($ch);
        curl_close($ch);
        throw new RuntimeException("Request to $url failed: $e");
    }
    $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    $decoded = json_decode((string) $raw, true);
    return [$status, is_array($decoded) ? $decoded : null];
}

/**
 * Blocks cross-site requests that change data: a POST/PUT/PATCH/DELETE from another website
 * (its Origin header names a different host) is refused.
 */
function check_origin(): void
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) return;
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') return; // same-origin requests from older browsers and server-to-server calls
    $allowed = parse_url((string) config('app_url'), PHP_URL_HOST);
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $originHost = parse_url($origin, PHP_URL_HOST);
    if ($originHost !== $allowed && $originHost !== preg_replace('/:\d+$/', '', $host)) {
        err('Cross-site request refused', 403);
    }
}
