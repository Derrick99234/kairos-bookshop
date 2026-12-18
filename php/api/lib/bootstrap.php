<?php
declare(strict_types=1);

if (PHP_VERSION_ID < 80100) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'This site needs PHP 8.1 or newer (server has ' . PHP_VERSION . ')']);
    exit;
}

/** Settings from lib/config.php. */
function config(string $key, mixed $default = null): mixed
{
    static $config = null;
    if ($config === null) {
        $file = __DIR__ . '/config.php';
        if (!is_file($file)) {
            http_response_code(500);
            header('Content-Type: application/json');
            echo json_encode(['error' => 'Server not configured: copy api/lib/config.sample.php to config.php']);
            exit;
        }
        $config = require $file;
    }
    return $config[$key] ?? $default;
}

// Any uncaught error becomes a JSON 500 (details only in debug mode); the full error goes to the PHP log.
set_exception_handler(function (Throwable $e): void {
    error_log('[kairos api] ' . $e);
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json');
    }
    $msg = config('debug') ? $e->getMessage() : 'Something went wrong';
    echo json_encode(['error' => $msg]);
});
set_error_handler(function (int $no, string $str, string $file, int $line): bool {
    if (!(error_reporting() & $no)) return false;
    throw new ErrorException($str, 0, $no, $file, $line);
});

date_default_timezone_set('UTC');

require __DIR__ . '/db.php';
require __DIR__ . '/http.php';
require __DIR__ . '/router.php';
require __DIR__ . '/auth.php';
require __DIR__ . '/validate.php';
require __DIR__ . '/shop.php';
require __DIR__ . '/storage.php';
require __DIR__ . '/paystack.php';
require __DIR__ . '/admin.php';
require __DIR__ . '/mail.php';
