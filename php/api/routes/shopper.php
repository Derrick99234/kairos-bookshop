<?php
declare(strict_types=1);

/* Cart, wishlist, reviews, contact form and newsletter. */

/* ---------- Cart ---------- */

route('GET', '/cart', function () {
    $user = require_user();
    $cart = one('SELECT * FROM `Cart` WHERE userId = ?', [$user['id']]);
    if (!$cart) ok(['items' => []]);

    $items = all('SELECT * FROM `CartItem` WHERE cartId = ?', [$cart['id']]);
    $variantIds = array_column($items, 'variantId');
    $variants = $variantIds
        ? index_by(all('SELECT ' . VARIANT_PUBLIC_COLUMNS . ' FROM `BookVariant` WHERE id IN (' . placeholders(count($variantIds)) . ')', $variantIds), 'id')
        : [];
    $books = $variants
        ? index_by(all('SELECT * FROM `Book` WHERE id IN (' . placeholders(count($variants)) . ')', array_values(array_unique(array_column($variants, 'bookId')))), 'id')
        : [];

    foreach ($items as &$item) {
        $v = $variants[$item['variantId']] ?? null;
        if ($v) $v['book'] = $books[$v['bookId']] ?? null;
        $item['variant'] = $v;
    }
    $cart['items'] = $items;
    ok($cart);
});

route('POST', '/cart/items', function () {
    $user = require_user();
    $b = body();
    $variantId = str_field($b, 'variantId');
    $quantity = array_key_exists('quantity', $b) ? $b['quantity'] : 1;
    if ($variantId === '') err('variantId is required');
    if (!is_int($quantity) || $quantity < 1) err('Quantity must be a positive whole number');
    if (!scalar('SELECT 1 FROM `BookVariant` WHERE id = ?', [$variantId])) err('Variant not found', 404);

    $cartId = cart_id_for($user['id']);
    $existing = one('SELECT id, quantity FROM `CartItem` WHERE cartId = ? AND variantId = ?', [$cartId, $variantId]);
    if ($existing) {
        update('CartItem', ['quantity' => $existing['quantity'] + $quantity], ['id' => $existing['id']]);
    } else {
        insert('CartItem', ['cartId' => $cartId, 'variantId' => $variantId, 'quantity' => $quantity]);
    }
    ok(['added' => true], 201);
});

/** The cart item, only if it is in this user's own cart. */
function own_cart_item(string $userId, string $itemId): ?array
{
    return one('SELECT ci.* FROM `CartItem` ci JOIN `Cart` c ON c.id = ci.cartId WHERE ci.id = ? AND c.userId = ?', [$itemId, $userId]);
}

route('PUT', '/cart/items/{id}', function (array $p) {
    $user = require_user();
    $quantity = body()['quantity'] ?? null;
    if (!is_int($quantity) || $quantity < 1) err('Invalid quantity');
    if (!own_cart_item($user['id'], $p['id'])) err('Item not found', 404);
    update('CartItem', ['quantity' => $quantity], ['id' => $p['id']]);
    ok(['updated' => true]);
});

route('DELETE', '/cart/items/{id}', function (array $p) {
    $user = require_user();
    if (!own_cart_item($user['id'], $p['id'])) err('Item not found', 404);
    q('DELETE FROM `CartItem` WHERE id = ?', [$p['id']]);
    ok(['deleted' => true]);
});

/* ---------- Wishlist ---------- */

route('GET', '/wishlist', function () {
    $user = require_user();
    $items = all('SELECT * FROM `WishlistItem` WHERE userId = ? ORDER BY createdAt DESC', [$user['id']]);
    $books = books_by_id(array_column($items, 'bookId'));
    foreach ($items as &$i) $i['book'] = $books[$i['bookId']] ?? null;
    ok($items);
});

// Toggles: adds the book, or removes it when it is already on the list.
route('POST', '/wishlist', function () {
    $user = require_user();
    $bookId = str_field(body(), 'bookId');
    if ($bookId === '') err('bookId is required');

    $existing = scalar('SELECT id FROM `WishlistItem` WHERE userId = ? AND bookId = ?', [$user['id'], $bookId]);
    if ($existing) {
        q('DELETE FROM `WishlistItem` WHERE id = ?', [$existing]);
        ok(['wishlisted' => false]);
    }
    if (!scalar('SELECT 1 FROM `Book` WHERE id = ?', [$bookId])) err('Book not found', 404);
    insert('WishlistItem', ['userId' => $user['id'], 'bookId' => $bookId, 'createdAt' => now_db()]);
    ok(['wishlisted' => true], 201);
});

route('DELETE', '/wishlist/{bookId}', function (array $p) {
    $user = require_user();
    $deleted = q('DELETE FROM `WishlistItem` WHERE userId = ? AND bookId = ?', [$user['id'], $p['bookId']])->rowCount();
    if (!$deleted) err('Not found', 404);
    ok(['deleted' => true]);
});

/* ---------- Reviews ---------- */

route('POST', '/reviews', function () {
    $user = require_user();
    $b = body();
    $bookId = str_field($b, 'bookId');
    $rating = $b['rating'] ?? null;
    if ($bookId === '') err('bookId is required');
    if (!is_int($rating) || $rating < 1 || $rating > 5) err('Rating must be a whole number from 1 to 5');
    if (!scalar('SELECT 1 FROM `Book` WHERE id = ?', [$bookId])) err('Book not found', 404);
    if (scalar('SELECT 1 FROM `Review` WHERE bookId = ? AND userId = ?', [$bookId, $user['id']])) err('You already reviewed this book');

    $id = insert('Review', ['bookId' => $bookId, 'userId' => $user['id'], 'rating' => $rating, 'comment' => str_field($b, 'comment'), 'createdAt' => now_db()]);
    ok(one('SELECT * FROM `Review` WHERE id = ?', [$id]), 201);
});

/* ---------- Contact form and newsletter ---------- */

route('POST', '/contact', function () {
    $b = body();
    $name = str_field($b, 'name');
    $email = str_field($b, 'email');
    $message = str_field($b, 'message');
    if ($name === '') err('Name is required');
    if (!is_email($email)) err('Invalid email address');
    if ($message === '') err('Message is required');

    $id = insert('ContactInquiry', ['name' => $name, 'email' => $email, 'phone' => str_field($b, 'phone'), 'message' => $message, 'createdAt' => now_db()]);
    ok(one('SELECT * FROM `ContactInquiry` WHERE id = ?', [$id]), 201);
});

route('POST', '/newsletter', function () {
    $email = strtolower(str_field(body(), 'email'));
    if (!is_email($email)) err('Invalid email address');

    $existing = one('SELECT id, subscribed FROM `NewsletterSubscriber` WHERE email = ?', [$email]);
    if ($existing) {
        if (!$existing['subscribed']) update('NewsletterSubscriber', ['subscribed' => true], ['id' => $existing['id']]);
        ok(['message' => 'Already subscribed']);
    }
    insert('NewsletterSubscriber', ['email' => $email, 'createdAt' => now_db()]);
    ok(['subscribed' => true], 201);
});
