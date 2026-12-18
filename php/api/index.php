<?php
declare(strict_types=1);

/*
 * Kairos Bookshop API (PHP). Every /api/... request arrives here (see .htaccess).
 * Each file in routes/ registers its routes with route(); dispatch() runs the matching one.
 */

require __DIR__ . '/lib/bootstrap.php';

foreach (glob(__DIR__ . '/routes/*.php') as $file) require $file;

check_origin();

// The path after /api, e.g. "/books/the-key-of-revival".
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api/index.php')), '/');
if ($base !== '' && str_starts_with($path, $base)) $path = substr($path, strlen($base));

dispatch($_SERVER['REQUEST_METHOD'] ?? 'GET', $path);
