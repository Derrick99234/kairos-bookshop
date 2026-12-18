<?php
declare(strict_types=1);

/*
 * Helpers that rebuild the nested shapes Prisma used to return (book → category, variants, …).
 * Variant download links are never included here: buyers get files through /api/download only.
 */

const VARIANT_PUBLIC_COLUMNS = 'id, bookId, format, price, comparePrice, priceUsd, comparePriceUsd, stock, sku';
const DEFAULT_USD_RATE = 1500;

/** Groups rows by one column: [value => [rows…]]. */
function group_by(array $rows, string $col): array
{
    $out = [];
    foreach ($rows as $r) $out[$r[$col]][] = $r;
    return $out;
}

/** Indexes rows by one column: [value => row]. */
function index_by(array $rows, string $col): array
{
    $out = [];
    foreach ($rows as $r) $out[$r[$col]] = $r;
    return $out;
}

/** Public variants (no download link) for these book ids, grouped by book. */
function variants_by_book(array $bookIds): array
{
    if (!$bookIds) return [];
    $rows = all('SELECT ' . VARIANT_PUBLIC_COLUMNS . ' FROM `BookVariant` WHERE bookId IN (' . placeholders(count($bookIds)) . ')', array_values($bookIds));
    return group_by($rows, 'bookId');
}

function categories_by_id(array $ids): array
{
    $ids = array_values(array_unique(array_filter($ids)));
    if (!$ids) return [];
    return index_by(all('SELECT * FROM `Category` WHERE id IN (' . placeholders(count($ids)) . ')', $ids), 'id');
}

/**
 * Adds category, variants and (optionally) the audio-link count to each book, like Prisma's
 * include: { category: true, variants: { omit: { downloadUrl } }, _count: { audioLinks } }.
 */
function with_book_relations(array $books, bool $audioCount = false): array
{
    if (!$books) return [];
    $ids = array_column($books, 'id');
    $variants = variants_by_book($ids);
    $categories = categories_by_id(array_column($books, 'categoryId'));
    $audio = [];
    if ($audioCount) {
        $rows = q('SELECT bookId, COUNT(*) AS n FROM `BookAudioLink` WHERE bookId IN (' . placeholders(count($ids)) . ') GROUP BY bookId', $ids)->fetchAll();
        foreach ($rows as $r) $audio[$r['bookId']] = (int) $r['n'];
    }
    foreach ($books as &$b) {
        $b['category'] = $categories[$b['categoryId']] ?? null;
        $b['variants'] = $variants[$b['id']] ?? [];
        if ($audioCount) $b['_count'] = ['audioLinks' => $audio[$b['id']] ?? 0];
    }
    return $books;
}

/** Books by id with their relations, as [id => book]. */
function books_by_id(array $ids): array
{
    $ids = array_values(array_unique(array_filter($ids)));
    if (!$ids) return [];
    return index_by(with_book_relations(all('SELECT * FROM `Book` WHERE id IN (' . placeholders(count($ids)) . ')', $ids)), 'id');
}

/** The dollar exchange rate the shop front uses. */
function usd_rate(): float
{
    $v = scalar('SELECT value FROM `StoreSetting` WHERE `key` = ?', ['usdRate']);
    $n = is_string($v) ? (float) str_replace(',', '', $v) : 0;
    return $n > 0 ? $n : DEFAULT_USD_RATE;
}

/** The user's cart id, creating the cart if they have none yet. */
function cart_id_for(string $userId): string
{
    $id = scalar('SELECT id FROM `Cart` WHERE userId = ?', [$userId]);
    if ($id) return (string) $id;
    try {
        return insert('Cart', ['userId' => $userId], true);
    } catch (PDOException $e) {
        // Two requests created it at the same time: use the one that won.
        $id = scalar('SELECT id FROM `Cart` WHERE userId = ?', [$userId]);
        if ($id) return (string) $id;
        throw $e;
    }
}
