<?php
declare(strict_types=1);

/* Shared helpers for the admin routes. */

/** Some old admin routes answered 401 "Unauthorized" instead of 403; kept so the pages behave the same. */
function require_admin_401(): array
{
    $u = current_user();
    if (!$u || $u['role'] !== 'ADMIN') err('Unauthorized', 401);
    return $u;
}

/** Page number and page size from the query string, like the old routes (size capped at 100). */
function paging(int $defaultLimit): array
{
    $page = max(1, (int) (query('page') ?: 1));
    $limit = min(100, max(1, (int) (query('limit') ?: $defaultLimit)));
    return [$page, $limit, ($page - 1) * $limit];
}

function pages_for(int $total, int $limit): int
{
    return max(1, (int) ceil($total / $limit));
}

/** A LIKE pattern that matches $text anywhere, with % and _ in it taken literally. */
function like(string $text): string
{
    return '%' . addcslashes($text, '%_\\') . '%';
}

/** Sends a CSV download and stops. */
function send_csv(string $fileName, array $header, array $rows): never
{
    $cell = function ($v): string {
        $s = (string) ($v ?? '');
        return preg_match('/[",\n]/', $s) ? '"' . str_replace('"', '""', $s) . '"' : $s;
    };
    $lines = [implode(',', $header)];
    foreach ($rows as $r) $lines[] = implode(',', array_map($cell, $r));
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $fileName . '"');
    header('Cache-Control: no-store');
    echo implode("\n", $lines);
    exit;
}

function today_utc(): DateTimeImmutable
{
    return new DateTimeImmutable('today', new DateTimeZone('UTC'));
}

function db_date(DateTimeImmutable $d): string
{
    return $d->format('Y-m-d H:i:s.v');
}

/* ---------- Orders ---------- */

// Paid and not cancelled: the orders that count as sales. Use with the order table aliased "o".
const SALE_SQL = "o.paymentStatus = 'PAID' AND o.status <> 'CANCELLED'";
const HAS_PRINTED_SQL = "EXISTS (SELECT 1 FROM `OrderItem` x WHERE x.orderId = o.id AND x.format = 'HARDCOPY')";
const ORDER_GROUPS = ['ship', 'payment', 'done', 'cancelled', 'all'];

/**
 * The order groups the admin works through. Paid orders become CONFIRMED; printed copies then move
 * to SHIPPED and DELIVERED as the admin updates them. SQL condition for the order table aliased "o".
 */
function order_group_sql(string $group): string
{
    return match ($group) {
        'ship' => "o.paymentStatus = 'PAID' AND o.status IN ('PENDING', 'CONFIRMED', 'PROCESSING') AND " . HAS_PRINTED_SQL,
        'payment' => "o.paymentStatus <> 'PAID' AND o.status <> 'CANCELLED'",
        'done' => SALE_SQL . " AND (o.status IN ('SHIPPED', 'DELIVERED') OR NOT " . HAS_PRINTED_SQL . ')',
        'cancelled' => "o.status = 'CANCELLED'",
        default => '1 = 1',
    };
}

/** Which group an order sits in, for labelling a single order. */
function order_group_of(array $order): string
{
    if ($order['status'] === 'CANCELLED') return 'cancelled';
    if ($order['paymentStatus'] !== 'PAID') return 'payment';
    $printed = (bool) array_filter($order['items'], fn($i) => $i['format'] === 'HARDCOPY');
    if ($printed && !in_array($order['status'], ['SHIPPED', 'DELIVERED'], true)) return 'ship';
    return 'done';
}

function count_orders(string $where, array $params = []): int
{
    return (int) scalar("SELECT COUNT(*) FROM `Order` o WHERE $where", $params);
}

/* ---------- Books ---------- */

const MAX_FEATURED = 4;
const BOOK_FORMATS = ['SOFTCOPY', 'HARDCOPY'];
const MISSING_PDF_SQL = "EXISTS (SELECT 1 FROM `BookVariant` v WHERE v.bookId = b.id AND v.format = 'SOFTCOPY' AND v.downloadUrl = '')";

/** Validates the formats sent by the editor. Returns [error, null] or [null, cleaned list]. */
function parse_variants(mixed $input): array
{
    if (!is_array($input) || !$input || !array_is_list($input)) return ['Turn on at least one format: softcopy or printed copy.', null];
    $seen = [];
    $out = [];
    foreach ($input as $raw) {
        $raw = is_array($raw) ? $raw : [];
        $format = (string) ($raw['format'] ?? '');
        if (!in_array($format, BOOK_FORMATS, true)) return ["Unknown format \"$format\"", null];
        if (isset($seen[$format])) return ['Each format can only be added once.', null];
        $seen[$format] = true;
        $price = $raw['price'] ?? null;
        if (!is_numeric($price) || (float) $price < 0) return ['Enter a price for the ' . ($format === 'SOFTCOPY' ? 'softcopy' : 'printed copy') . '.', null];
        $out[] = [
            'format' => $format,
            'price' => (float) $price,
            'comparePrice' => max(0.0, (float) (is_numeric($raw['comparePrice'] ?? null) ? $raw['comparePrice'] : 0)),
            'priceUsd' => max(0.0, (float) (is_numeric($raw['priceUsd'] ?? null) ? $raw['priceUsd'] : 0)),
            'comparePriceUsd' => max(0.0, (float) (is_numeric($raw['comparePriceUsd'] ?? null) ? $raw['comparePriceUsd'] : 0)),
            'stock' => $format === 'HARDCOPY' ? max(0, (int) floor((float) (is_numeric($raw['stock'] ?? null) ? $raw['stock'] : 0))) : 0,
            'sku' => mb_substr((string) ($raw['sku'] ?? ''), 0, 60),
            'downloadUrl' => (string) ($raw['downloadUrl'] ?? ''),
        ];
    }
    return [null, $out];
}

/** A book can only be on the store when its softcopy (if it has one) has a PDF. */
function publish_problem(array $variants): ?string
{
    foreach ($variants as $v) {
        if ($v['format'] === 'SOFTCOPY' && ($v['downloadUrl'] ?? '') === '') return 'Upload the PDF for the softcopy before putting this book on the store.';
    }
    return null;
}

/**
 * Saves formats without breaking past orders: existing formats are updated in place (orders and
 * downloads keep pointing at them); a removed format is deleted only if nobody has ordered it.
 * Returns an error message if a removed format can't be deleted.
 */
function save_variants(string $bookId, array $variants): ?string
{
    $existing = all('SELECT v.id, v.format, (SELECT COUNT(*) FROM `OrderItem` oi WHERE oi.variantId = v.id) AS orders FROM `BookVariant` v WHERE v.bookId = ?', [$bookId]);
    $keep = array_column($variants, 'format');
    $removed = array_filter($existing, fn($e) => !in_array($e['format'], $keep, true));
    foreach ($removed as $old) {
        if ($old['orders'] > 0) {
            return $old['format'] === 'SOFTCOPY'
                ? "The softcopy has past orders, so it can't be removed. Hide the book instead to stop selling it."
                : "The printed copy has past orders, so it can't be removed. Set its stock to 0 to stop selling it.";
        }
    }
    foreach ($removed as $old) {
        q('DELETE FROM `CartItem` WHERE variantId = ?', [$old['id']]);
        q('DELETE FROM `BookVariant` WHERE id = ?', [$old['id']]);
    }
    foreach ($variants as $v) {
        $fields = ['price', 'comparePrice', 'priceUsd', 'comparePriceUsd', 'stock', 'sku', 'downloadUrl'];
        $id = scalar('SELECT id FROM `BookVariant` WHERE bookId = ? AND format = ?', [$bookId, $v['format']]);
        if ($id) update('BookVariant', array_intersect_key($v, array_flip($fields)), ['id' => $id]);
        else insert('BookVariant', ['bookId' => $bookId] + $v);
    }
    return null;
}

/** Keeps at most MAX_FEATURED books featured, dropping the oldest picks. */
function enforce_max_featured(): void
{
    $ids = q('SELECT id FROM `Book` WHERE featured = 1 ORDER BY featuredAt DESC')->fetchAll(PDO::FETCH_COLUMN);
    $drop = array_slice($ids, MAX_FEATURED);
    if ($drop) q('UPDATE `Book` SET featured = 0, featuredAt = NULL WHERE id IN (' . placeholders(count($drop)) . ')', $drop);
}

function unique_book_slug(string $title, ?string $ignoreId = null): string
{
    $base = strtolower($title);
    $base = str_replace('&', 'and', $base);
    $base = trim(preg_replace('/[^a-z0-9]+/', '-', $base), '-') ?: 'book';
    $slug = $base;
    for ($n = 1; ; $n++) {
        $hit = scalar('SELECT id FROM `Book` WHERE slug = ?', [$slug]);
        if (!$hit || $hit === $ignoreId) return $slug;
        $slug = "$base-$n";
    }
}

/** Channels an audiobook can be listened on (same ids as the frontend's AUDIO_PLATFORMS). */
const AUDIO_PLATFORM_IDS = [
    'youtube', 'spotify', 'apple-podcasts', 'audible', 'pocket-casts', 'podcast-addict', 'deezer', 'player-fm',
    'iheartradio', 'pandora', 'anghami', 'overcast', 'castro', 'castbox', 'goodpods', 'metacast', 'google', 'boomplay', 'other',
];

/** Validates audiobook links from the admin form. Returns [error, null] or [null, cleaned links]. */
function parse_audio_links(mixed $input): array
{
    if ($input === null) return [null, []];
    if (!is_array($input) || !array_is_list($input)) return ['Audiobook links must be a list', null];
    $links = [];
    foreach ($input as $i => $raw) {
        $raw = is_array($raw) ? $raw : [];
        $url = trim((string) ($raw['url'] ?? ''));
        $platform = (string) ($raw['platform'] ?? '');
        if ($url === '') continue; // ignore empty rows the admin left behind
        $n = $i + 1;
        if (!in_array($platform, AUDIO_PLATFORM_IDS, true)) return ["Audiobook link $n: choose a channel", null];
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));
        if (!in_array($scheme, ['http', 'https'], true) || !parse_url($url, PHP_URL_HOST)) return ["Audiobook link $n: enter a full web address starting with https://", null];
        $label = mb_substr(trim((string) ($raw['label'] ?? '')), 0, 60);
        if ($platform === 'other' && $label === '') return ["Audiobook link $n: give the channel a name", null];
        $links[] = ['platform' => $platform, 'label' => $platform === 'other' ? $label : '', 'url' => $url, 'sortOrder' => count($links)];
    }
    return [null, $links];
}

/** Sets (or creates) a store setting. */
function set_setting(string $key, string $value): void
{
    q('INSERT INTO `StoreSetting` (id, `key`, value) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)', [new_id(), $key, $value]);
}
