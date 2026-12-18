<?php
declare(strict_types=1);

/** The shared database connection. Dates are stored in UTC, as Prisma did. */
function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', config('db_host', 'localhost'), config('db_name'));
        $pdo = new PDO($dsn, config('db_user'), config('db_pass'), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,   // numbers come back as numbers, not strings
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        $pdo->exec("SET time_zone = '+00:00'");
    }
    return $pdo;
}

// Columns stored as TINYINT(1) that the frontend expects as true/false.
const BOOL_COLUMNS = ['featured', 'published', 'isDefault', 'replied', 'subscribed'];
// Columns stored as DATETIME that the frontend expects as ISO strings ("2026-12-18T10:00:00.000Z").
const DATE_COLUMNS = ['createdAt', 'updatedAt', 'featuredAt', 'shippedAt', 'expires'];

/** Converts one database row to the shape the frontend expects. */
function shape_row(array $row): array
{
    foreach ($row as $k => $v) {
        if ($v === null) continue;
        if (in_array($k, BOOL_COLUMNS, true)) $row[$k] = (bool) $v;
        elseif (in_array($k, DATE_COLUMNS, true)) $row[$k] = iso_date((string) $v);
    }
    return $row;
}

function iso_date(string $mysql): string
{
    $d = new DateTimeImmutable($mysql, new DateTimeZone('UTC'));
    return $d->format('Y-m-d\TH:i:s.v\Z');
}

/** Current time in the format stored in DATETIME(3) columns. */
function now_db(int $plusSeconds = 0): string
{
    $d = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    if ($plusSeconds) $d = $d->modify(sprintf('%+d seconds', $plusSeconds));
    return $d->format('Y-m-d H:i:s.v');
}

/** Runs a query with ? or :name placeholders. */
function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    foreach ($params as $k => $v) {
        $name = is_int($k) ? $k + 1 : (str_starts_with($k, ':') ? $k : ":$k");
        $type = match (true) {
            is_bool($v) => PDO::PARAM_BOOL,
            is_int($v) => PDO::PARAM_INT,
            $v === null => PDO::PARAM_NULL,
            default => PDO::PARAM_STR,
        };
        $st->bindValue($name, is_bool($v) ? (int) $v : $v, $type);
    }
    $st->execute();
    return $st;
}

/** All rows, shaped for the frontend. */
function all(string $sql, array $params = []): array
{
    return array_map('shape_row', q($sql, $params)->fetchAll());
}

/** First row (shaped) or null. */
function one(string $sql, array $params = []): ?array
{
    $row = q($sql, $params)->fetch();
    return $row === false ? null : shape_row($row);
}

/** First column of the first row. */
function scalar(string $sql, array $params = []): mixed
{
    $v = q($sql, $params)->fetchColumn();
    return $v === false ? null : $v;
}

/** Inserts a row; adds id (and createdAt/updatedAt when the table has them) unless given. Returns the id. */
function insert(string $table, array $data, bool $timestamps = false): string
{
    $data['id'] ??= new_id();
    if ($timestamps) {
        $data['createdAt'] ??= now_db();
        $data['updatedAt'] ??= now_db();
    }
    $cols = array_keys($data);
    $sql = sprintf(
        'INSERT INTO `%s` (%s) VALUES (%s)',
        $table,
        implode(', ', array_map(fn($c) => "`$c`", $cols)),
        implode(', ', array_map(fn($c) => ":$c", $cols)),
    );
    q($sql, $data);
    return $data['id'];
}

/** Updates columns of the rows matching $where (column => value). Returns the number of rows changed. */
function update(string $table, array $data, array $where, bool $touch = false): int
{
    if ($touch) $data['updatedAt'] = now_db();
    $params = [];
    $set = [];
    foreach ($data as $c => $v) { $set[] = "`$c` = :s_$c"; $params["s_$c"] = $v; }
    $cond = [];
    foreach ($where as $c => $v) { $cond[] = "`$c` = :w_$c"; $params["w_$c"] = $v; }
    return q(sprintf('UPDATE `%s` SET %s WHERE %s', $table, implode(', ', $set), implode(' AND ', $cond)), $params)->rowCount();
}

/** A new unique id in the same style as Prisma's cuid(): starts with "c", 25 lowercase letters/digits. */
function new_id(): string
{
    $time = base_convert((string) (int) (microtime(true) * 1000), 10, 36);
    $rand = '';
    while (strlen($rand) < 16) $rand .= base_convert((string) random_int(0, 36 ** 4 - 1), 10, 36);
    return substr('c' . $time . $rand, 0, 25);
}

/** Runs $fn inside a transaction; rolls back if it throws. */
function transaction(callable $fn): mixed
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $result = $fn();
        $pdo->commit();
        return $result;
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

/** "?, ?, ?" for an IN (...) list of $n values. */
function placeholders(int $n): string
{
    return implode(', ', array_fill(0, max(1, $n), '?'));
}
