<?php
declare(strict_types=1);

function is_email(mixed $v): bool
{
    return is_string($v) && filter_var($v, FILTER_VALIDATE_EMAIL) !== false;
}

/** A body field as a trimmed string ('' when missing or not a string). */
function str_field(array $data, string $key, string $default = ''): string
{
    $v = $data[$key] ?? $default;
    return is_string($v) ? trim($v) : (is_numeric($v) ? (string) $v : $default);
}

/** A body field as a number, or $default when missing / not numeric. */
function num_field(array $data, string $key, float $default = 0): float
{
    $v = $data[$key] ?? null;
    return is_numeric($v) ? (float) $v : $default;
}

function int_field(array $data, string $key, int $default = 0): int
{
    $v = $data[$key] ?? null;
    return is_numeric($v) ? (int) $v : $default;
}

function bool_field(array $data, string $key, bool $default = false): bool
{
    $v = $data[$key] ?? null;
    return is_bool($v) ? $v : $default;
}

/** Same as the old slugify(): lowercase, spaces to dashes, other symbols dropped. */
function slugify(string $text): string
{
    $s = strtolower($text);
    $s = preg_replace('/[^\w\s-]/u', '', $s);
    $s = preg_replace('/\s+/', '-', $s);
    $s = preg_replace('/-+/', '-', $s);
    return trim($s);
}
