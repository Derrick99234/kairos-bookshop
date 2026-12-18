<?php
declare(strict_types=1);

/**
 * Tiny router. Patterns look like the old Next.js folders:
 *   route('GET', '/books/{slug}', fn($p) => ...)   // $p['slug']
 *   route('GET', '/files/{path*}', ...)             // {name*} matches the rest, slashes included
 */
final class Router
{
    /** @var array<int, array{string, string, callable}> */
    public static array $routes = [];
}

function route(string $method, string $pattern, callable $handler): void
{
    $regex = preg_replace_callback('/\{(\w+)(\*?)\}/', function ($m) {
        return $m[2] === '*' ? "(?P<{$m[1]}>.+)" : "(?P<{$m[1]}>[^/]+)";
    }, $pattern);
    Router::$routes[] = [strtoupper($method), '#^' . $regex . '$#', $handler];
}

/** Finds the route for this request and runs it; 404/405 as JSON when none matches. */
function dispatch(string $method, string $path): void
{
    $path = '/' . trim($path, '/');
    $allowed = [];
    foreach (Router::$routes as [$m, $regex, $handler]) {
        if (!preg_match($regex, $path, $match)) continue;
        if ($m !== $method && !($m === 'GET' && $method === 'HEAD')) { $allowed[] = $m; continue; }
        $params = array_map('rawurldecode', array_filter($match, 'is_string', ARRAY_FILTER_USE_KEY));
        $handler($params);
        return;
    }
    if ($allowed) {
        header('Allow: ' . implode(', ', array_unique($allowed)));
        err('Method not allowed', 405);
    }
    err('Not found', 404);
}
