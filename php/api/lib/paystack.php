<?php
declare(strict_types=1);

const PAYSTACK_API = 'https://api.paystack.co';

/** The secret key: the admin settings page takes priority over config.php. */
function paystack_secret(): string
{
    $fromSettings = (string) (scalar('SELECT value FROM `StoreSetting` WHERE `key` = ?', ['paystackSecretKey']) ?? '');
    return $fromSettings !== '' ? $fromSettings : (string) config('paystack_secret_key', '');
}

/** Calls Paystack and returns its decoded reply (always an array). */
function paystack(string $method, string $path, ?array $body = null): array
{
    $secret = paystack_secret();
    if ($secret === '') throw new RuntimeException('Paystack is not connected. Add your keys in Settings → Payments.');
    [, $reply] = http_json(
        $method,
        PAYSTACK_API . $path,
        ['Authorization: Bearer ' . $secret, 'Content-Type: application/json'],
        $body === null ? null : json_encode($body),
    );
    return $reply ?? ['status' => false, 'message' => 'Paystack did not respond'];
}

/** Starts a payment; $amount is in naira. */
function paystack_initialize(string $email, float $amount, string $reference, array $metadata, string $callbackUrl): array
{
    return paystack('POST', '/transaction/initialize', [
        'email' => $email,
        'amount' => (int) round($amount * 100), // kobo
        'reference' => $reference,
        'metadata' => $metadata,
        'callback_url' => $callbackUrl,
    ]);
}

function paystack_verify(string $reference): array
{
    return paystack('GET', '/transaction/verify/' . rawurlencode($reference));
}

/**
 * Looks for a successful Paystack transaction for an order, matched by the orderId the checkout puts in
 * the transaction metadata, from an hour before the order up to 7 days after. Null when there is none.
 */
function paystack_find_payment(string $orderId, string $createdAtIso): ?array
{
    $created = new DateTimeImmutable($createdAtIso);
    $from = $created->modify('-1 hour')->format('Y-m-d\TH:i:s.v\Z');
    $to = $created->modify('+7 days')->format('Y-m-d\TH:i:s.v\Z');
    for ($page = 1; $page <= 5; $page++) {
        $reply = paystack('GET', '/transaction?' . http_build_query(['status' => 'success', 'perPage' => 100, 'page' => $page, 'from' => $from, 'to' => $to]));
        if (empty($reply['status'])) throw new RuntimeException($reply['message'] ?? 'Paystack did not respond');
        $txns = is_array($reply['data'] ?? null) ? $reply['data'] : [];
        foreach ($txns as $t) {
            if (is_array($t['metadata'] ?? null) && ($t['metadata']['orderId'] ?? null) === $orderId) {
                return [
                    'reference' => $t['reference'],
                    'amount' => (int) $t['amount'],
                    'paidAt' => $t['paid_at'] ?? '',
                    'channel' => $t['channel'] ?? '',
                    'last4' => $t['authorization']['last4'] ?? '',
                ];
            }
        }
        if (count($txns) < 100) break;
    }
    return null;
}

/**
 * Marks an order paid and releases its books, exactly once: printed copies take stock and wait to be
 * shipped, softcopies become downloadable, the customer's cart is emptied and the confirmation email is sent.
 * Returns true if this call did the work, false if the order was already paid.
 */
function fulfil_paid_order(string $orderId, string $reference): bool
{
    $claimed = transaction(function () use ($orderId, $reference) {
        // Claiming the order and taking stock happen together, so a repeat call (refresh, retry) changes nothing.
        $n = q("UPDATE `Order` SET paymentStatus = 'PAID', status = 'CONFIRMED', paymentReference = ?, updatedAt = ? WHERE id = ? AND paymentStatus <> 'PAID'", [$reference, now_db(), $orderId])->rowCount();
        if ($n !== 1) return false;

        $order = one('SELECT userId FROM `Order` WHERE id = ?', [$orderId]);
        foreach (all('SELECT id, variantId, quantity, format FROM `OrderItem` WHERE orderId = ?', [$orderId]) as $item) {
            if ($item['format'] === 'HARDCOPY') {
                if ($item['variantId']) q('UPDATE `BookVariant` SET stock = stock - ? WHERE id = ?', [$item['quantity'], $item['variantId']]);
                update('OrderItem', ['fulfillmentStatus' => 'SHIPPING'], ['id' => $item['id']]);
            } else {
                update('OrderItem', ['fulfillmentStatus' => 'DOWNLOADABLE'], ['id' => $item['id']]);
            }
        }
        q('DELETE ci FROM `CartItem` ci JOIN `Cart` c ON c.id = ci.cartId WHERE c.userId = ?', [$order['userId']]);
        return true;
    });

    if ($claimed) {
        $order = one('SELECT email, orderNumber FROM `Order` WHERE id = ?', [$orderId]);
        try {
            send_order_confirmation($order['email'], $order['orderNumber']);
        } catch (Throwable $e) {
            // The order is paid either way; a failed email must not undo that.
            error_log('[kairos email] order confirmation failed: ' . $e->getMessage());
        }
    }
    return $claimed;
}

/** An order with its items (each with book slug + image) and shipping address, like the old Prisma include. */
function order_with_details(array $order): array
{
    $items = all('SELECT * FROM `OrderItem` WHERE orderId = ?', [$order['id']]);
    $books = [];
    $bookIds = array_values(array_unique(array_column($items, 'bookId')));
    if ($bookIds) {
        foreach (all('SELECT id, slug, imageUrl FROM `Book` WHERE id IN (' . placeholders(count($bookIds)) . ')', $bookIds) as $b) {
            $books[$b['id']] = ['slug' => $b['slug'], 'imageUrl' => $b['imageUrl']];
        }
    }
    foreach ($items as &$i) $i['book'] = $books[$i['bookId']] ?? null;
    $order['items'] = $items;
    $order['shippingAddress'] = $order['shippingAddressId'] ? one('SELECT * FROM `Address` WHERE id = ?', [$order['shippingAddressId']]) : null;
    return $order;
}

/** Order number in the old format: "KB-" plus 6 letters/digits. */
function generate_order_number(): string
{
    $chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    $s = '';
    for ($i = 0; $i < 6; $i++) $s .= $chars[random_int(0, 35)];
    return "KB-$s";
}
