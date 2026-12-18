<?php
declare(strict_types=1);

/* Checkout with Paystack, payment confirmation, and the customer's orders. */

route('POST', '/checkout', function () {
    $user = require_user();
    $b = body();

    $items = all(
        'SELECT ci.quantity, v.id AS variantId, v.format, v.price, bk.id AS bookId, bk.title
           FROM `CartItem` ci
           JOIN `Cart` c ON c.id = ci.cartId
           JOIN `BookVariant` v ON v.id = ci.variantId
           JOIN `Book` bk ON bk.id = v.bookId
          WHERE c.userId = ?',
        [$user['id']],
    );
    if (!$items) err('Cart is empty');

    $hasPrinted = (bool) array_filter($items, fn($i) => $i['format'] === 'HARDCOPY');

    // A saved address must belong to the signed-in customer.
    $shippingId = null;
    if (($savedId = str_field($b, 'shippingAddressId')) !== '') {
        $shippingId = scalar('SELECT id FROM `Address` WHERE id = ? AND userId = ?', [$savedId, $user['id']]);
        if (!$shippingId) err('That delivery address could not be found');
    }
    $street = str_field($b, 'street');
    $city = str_field($b, 'city');
    if (!$shippingId && $street !== '' && $city !== '') {
        $shippingId = insert('Address', ['userId' => $user['id'], 'street' => $street, 'city' => $city, 'state' => str_field($b, 'state'), 'isDefault' => false]);
    }
    if ($hasPrinted && !$shippingId) err('Add a delivery address for your printed copy');

    $subtotal = array_reduce($items, fn($sum, $i) => $sum + $i['price'] * $i['quantity'], 0.0);
    // Delivery isn't charged at checkout: fees depend on the destination and are arranged with the customer.
    $shipping = 0.0;
    $total = $subtotal + $shipping;

    $orderId = transaction(function () use ($user, $b, $items, $subtotal, $shipping, $total, $hasPrinted, $shippingId) {
        // Order numbers are unique; on the rare clash, pick another.
        for ($try = 0; ; $try++) {
            try {
                $id = insert('Order', [
                    'orderNumber' => generate_order_number(),
                    'userId' => $user['id'],
                    'email' => $user['email'],
                    'phone' => mb_substr(str_field($b, 'phone'), 0, 30),
                    'subtotal' => $subtotal,
                    'shipping' => $shipping,
                    'total' => $total,
                    'paymentStatus' => 'UNPAID',
                    'shippingAddressId' => $hasPrinted ? $shippingId : null,
                ], true);
                break;
            } catch (PDOException $e) {
                if ($try >= 4 || ($e->errorInfo[1] ?? 0) !== 1062) throw $e; // 1062 = duplicate key
            }
        }
        foreach ($items as $i) {
            insert('OrderItem', [
                'orderId' => $id,
                'bookId' => $i['bookId'],
                'variantId' => $i['variantId'],
                'title' => $i['title'],
                'price' => $i['price'],
                'quantity' => $i['quantity'],
                'format' => $i['format'],
                'fulfillmentStatus' => 'PENDING',
            ]);
        }
        return $id;
    });
    $order = one('SELECT * FROM `Order` WHERE id = ?', [$orderId]);

    $reference = 'KB-' . $order['orderNumber'] . '-' . bin2hex(random_bytes(4));
    $payment = paystack_initialize($user['email'], $total, $reference, ['orderId' => $orderId], app_url('/checkout/callback'));
    if (empty($payment['status'])) err($payment['message'] ?? 'Payment initiation failed', 400);

    ok(['authorization_url' => $payment['data']['authorization_url'], 'order' => $order]);
});

/**
 * Confirms a Paystack payment and fulfils the order exactly once.
 * Returns { verified, status, orderId?, orderNumber? }. `verified` is only true for a successful,
 * fully-paid transaction, so the callback page can show the right result.
 */
route('POST', '/checkout/verify', function () {
    $reference = body()['reference'] ?? null;
    if (!is_string($reference) || $reference === '') err('Reference is required');

    $payment = paystack_verify($reference);
    $payStatus = $payment['data']['status'] ?? null;
    if (empty($payment['status']) || $payStatus !== 'success') ok(['verified' => false, 'status' => $payStatus ?: 'failed']);

    // Find the order: by the id Paystack echoes back, else by the order number inside the reference
    // ("KB-<orderNumber>-<random>", where orderNumber itself is "KB-XXXXXX").
    $orderId = $payment['data']['metadata']['orderId'] ?? null;
    $order = null;
    if (is_string($orderId) && $orderId !== '') {
        $order = one('SELECT * FROM `Order` WHERE id = ?', [$orderId]);
    } elseif (preg_match('/^KB-(KB-[A-Z0-9]+)-[0-9a-f]+$/', $reference, $m)) {
        $order = one('SELECT * FROM `Order` WHERE orderNumber = ?', [$m[1]]);
    }
    if (!$order) ok(['verified' => false, 'status' => 'order_not_found']);

    // Paystack amounts are in kobo. Never fulfil an order for less than it costs.
    $expected = (int) round($order['total'] * 100);
    if ((int) ($payment['data']['amount'] ?? 0) < $expected) {
        error_log("[kairos paystack] amount mismatch for order {$order['orderNumber']}: paid {$payment['data']['amount']}, expected $expected");
        ok(['verified' => false, 'status' => 'amount_mismatch', 'orderNumber' => $order['orderNumber']]);
    }

    fulfil_paid_order($order['id'], $reference);
    ok(['verified' => true, 'status' => 'success', 'orderId' => $order['id'], 'orderNumber' => $order['orderNumber']]);
});

route('GET', '/orders', function () {
    $user = require_user();
    $orders = all('SELECT * FROM `Order` WHERE userId = ? ORDER BY createdAt DESC', [$user['id']]);
    ok(array_map('order_with_details', $orders));
});

route('GET', '/orders/{id}', function (array $p) {
    $user = require_user();
    $order = one('SELECT * FROM `Order` WHERE id = ?', [$p['id']]);
    if (!$order || ($user['role'] !== 'ADMIN' && $order['userId'] !== $user['id'])) err('Order not found', 404);
    ok(order_with_details($order));
});

const ORDER_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'];

route('PUT', '/orders/{id}/status', function (array $p) {
    $user = require_user();
    $status = body()['status'] ?? null;
    if (!in_array($status, ORDER_STATUSES, true)) err('Invalid status');

    $order = one('SELECT * FROM `Order` WHERE id = ?', [$p['id']]);
    if (!$order) err('Order not found', 404);
    $isAdmin = $user['role'] === 'ADMIN';
    if (!$isAdmin && $order['userId'] !== $user['id']) err('Forbidden', 403);
    if (!$isAdmin && $status !== 'CANCELLED') err('You can only cancel orders');
    if (!$isAdmin && $order['status'] !== 'PENDING') err('Only pending orders can be cancelled');

    transaction(function () use ($order, $status) {
        update('Order', ['status' => $status], ['id' => $order['id']], true);
        // Stock is only taken when an order is paid, so only paid orders give it back.
        if ($status === 'CANCELLED' && $order['status'] !== 'CANCELLED' && $order['paymentStatus'] === 'PAID') {
            // One update per line (a join update would count a book that appears on two lines only once).
            foreach (all("SELECT variantId, quantity FROM `OrderItem` WHERE orderId = ? AND format = 'HARDCOPY' AND variantId IS NOT NULL", [$order['id']]) as $i) {
                q('UPDATE `BookVariant` SET stock = stock + ? WHERE id = ?', [$i['quantity'], $i['variantId']]);
            }
        }
    });
    ok(['updated' => true]);
});
