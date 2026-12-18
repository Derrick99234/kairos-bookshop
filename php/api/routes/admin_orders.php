<?php
declare(strict_types=1);

/* Admin: dashboard, sidebar counts, orders and Paystack payment checks. */

function order_date_from(string $filter): ?DateTimeImmutable
{
    $today = today_utc();
    return match ($filter) {
        'today' => $today,
        'week' => $today->modify('-6 days'),
        '30' => $today->modify('-29 days'),
        'year' => $today->setDate((int) $today->format('Y'), 1, 1),
        default => null,
    };
}

/** Adds user {name, email} and items (with book image + slug) to a list of orders. */
function admin_orders_with_items(array $orders, bool $withAddress = false): array
{
    if (!$orders) return [];
    $ids = array_column($orders, 'id');
    $items = group_by(all(
        'SELECT oi.orderId, oi.id, oi.title, oi.quantity, oi.price, oi.format, b.imageUrl AS bookImageUrl, b.slug AS bookSlug
           FROM `OrderItem` oi LEFT JOIN `Book` b ON b.id = oi.bookId
          WHERE oi.orderId IN (' . placeholders(count($ids)) . ')',
        $ids,
    ), 'orderId');
    $userIds = array_values(array_unique(array_column($orders, 'userId')));
    $users = index_by(all('SELECT id, name, email FROM `User` WHERE id IN (' . placeholders(count($userIds)) . ')', $userIds), 'id');
    $addrIds = array_values(array_filter(array_unique(array_column($orders, 'shippingAddressId'))));
    $addresses = ($withAddress && $addrIds) ? index_by(all('SELECT * FROM `Address` WHERE id IN (' . placeholders(count($addrIds)) . ')', $addrIds), 'id') : [];

    foreach ($orders as &$o) {
        $u = $users[$o['userId']] ?? null;
        $o['user'] = $u ? ['name' => $u['name'], 'email' => $u['email']] : null;
        $o['items'] = array_map(fn($i) => [
            'id' => $i['id'], 'title' => $i['title'], 'quantity' => $i['quantity'], 'price' => $i['price'], 'format' => $i['format'],
            'book' => $i['bookSlug'] === null ? null : ['imageUrl' => $i['bookImageUrl'], 'slug' => $i['bookSlug']],
        ], $items[$o['id']] ?? []);
        if ($withAddress) $o['shippingAddress'] = $o['shippingAddressId'] ? ($addresses[$o['shippingAddressId']] ?? null) : null;
    }
    return $orders;
}

/**
 * Orders for the admin, grouped by what needs doing next.
 * ?group=ship|payment|done|cancelled|all &q= &date=today|week|30|year &format=printed|soft &page= &export=csv
 */
route('GET', '/admin/orders', function () {
    require_admin();
    $group = in_array(query('group'), ORDER_GROUPS, true) ? query('group') : 'ship';
    [$page, $limit, $offset] = paging(20);

    $where = [order_group_sql($group)];
    $params = [];
    if (($q = query('q')) !== '') {
        $where[] = '(o.orderNumber LIKE ? OR o.email LIKE ? OR EXISTS (SELECT 1 FROM `User` u WHERE u.id = o.userId AND u.name LIKE ?))';
        array_push($params, like($q), like($q), like($q));
    }
    if ($since = order_date_from(query('date'))) { $where[] = 'o.createdAt >= ?'; $params[] = db_date($since); }
    if (query('format') === 'printed') $where[] = HAS_PRINTED_SQL;
    if (query('format') === 'soft') $where[] = 'NOT ' . HAS_PRINTED_SQL;
    $whereSql = implode(' AND ', $where);

    if (query('export') === 'csv') {
        $orders = admin_orders_with_items(all("SELECT o.* FROM `Order` o WHERE $whereSql ORDER BY o.createdAt DESC LIMIT 5000", $params), true);
        $rows = array_map(fn($o) => [
            $o['orderNumber'], str_replace('T', ' ', substr($o['createdAt'], 0, 16)), $o['user']['name'] ?? '', $o['email'], $o['phone'],
            implode('; ', array_map(fn($i) => "{$i['title']} (" . ($i['format'] === 'HARDCOPY' ? 'printed' : 'softcopy') . ") x{$i['quantity']}", $o['items'])),
            $o['subtotal'], $o['shipping'], $o['total'], $o['paymentStatus'], $o['status'], $o['trackingNumber'],
            $o['shippingAddress'] ? implode(', ', array_filter([$o['shippingAddress']['street'], $o['shippingAddress']['city'], $o['shippingAddress']['state'], $o['shippingAddress']['country']])) : '',
        ], $orders);
        send_csv("orders-$group-" . gmdate('Y-m-d') . '.csv', ['Order', 'Date', 'Customer', 'Email', 'Phone', 'Books', 'Subtotal', 'Delivery', 'Total', 'Payment', 'Status', 'Tracking', 'Address'], $rows);
    }

    $orders = admin_orders_with_items(all("SELECT o.* FROM `Order` o WHERE $whereSql ORDER BY o.createdAt DESC LIMIT $limit OFFSET $offset", $params));
    $total = count_orders($whereSql, $params);
    $counts = [];
    foreach (ORDER_GROUPS as $g) $counts[$g] = count_orders(order_group_sql($g));

    ok(['orders' => $orders, 'total' => $total, 'page' => $page, 'pages' => pages_for($total, $limit), 'counts' => $counts]);
});

/** One order for the admin: customer, address, items with fulfilment state. */
function admin_load_order(string $id): ?array
{
    $o = one('SELECT * FROM `Order` WHERE id = ?', [$id]);
    if (!$o) return null;
    $u = one('SELECT id, name, email, phone FROM `User` WHERE id = ?', [$o['userId']]);
    $o['user'] = $u;
    $o['shippingAddress'] = $o['shippingAddressId'] ? one('SELECT * FROM `Address` WHERE id = ?', [$o['shippingAddressId']]) : null;
    $o['items'] = array_map(fn($i) => [
        'id' => $i['id'], 'title' => $i['title'], 'quantity' => $i['quantity'], 'price' => $i['price'], 'format' => $i['format'],
        'fulfillmentStatus' => $i['fulfillmentStatus'],
        'book' => $i['bookSlug'] === null ? null : ['imageUrl' => $i['bookImageUrl'], 'slug' => $i['bookSlug']],
    ], all('SELECT oi.*, b.imageUrl AS bookImageUrl, b.slug AS bookSlug FROM `OrderItem` oi LEFT JOIN `Book` b ON b.id = oi.bookId WHERE oi.orderId = ?', [$id]));
    return $o;
}

route('GET', '/admin/orders/{id}', function (array $p) {
    require_admin();
    $order = admin_load_order($p['id']);
    if (!$order) err('Order not found', 404);
    $orderCount = count_orders('o.userId = ?', [$order['userId']]);
    $spent = (float) (scalar('SELECT SUM(o.total) FROM `Order` o WHERE o.userId = ? AND ' . SALE_SQL, [$order['userId']]) ?? 0);
    ok(['order' => $order, 'group' => order_group_of($order), 'customer' => ['orderCount' => $orderCount, 'spent' => $spent]]);
});

/**
 * Body: { action: "ship", trackingNumber? } | { action: "unship" } | { action: "deliver" } | { action: "cancel" }
 *     | { adminNote } | { trackingNumber }
 */
route('PATCH', '/admin/orders/{id}', function (array $p) {
    require_admin();
    $id = $p['id'];
    $b = body();
    $order = admin_load_order($id);
    if (!$order) err('Order not found', 404);
    $printed = array_values(array_filter($order['items'], fn($i) => $i['format'] === 'HARDCOPY'));
    $emailSent = null;

    switch ($b['action'] ?? null) {
        case 'ship':
            if ($order['paymentStatus'] !== 'PAID') err("This order isn't paid yet, so it can't be shipped.");
            if (!$printed) err('This order has no printed copies to ship.');
            if ($order['status'] === 'CANCELLED') err('This order was cancelled.');
            $tracking = is_string($b['trackingNumber'] ?? null) ? mb_substr(trim($b['trackingNumber']), 0, 100) : $order['trackingNumber'];
            transaction(function () use ($id, $tracking) {
                update('Order', ['status' => 'SHIPPED', 'shippedAt' => now_db(), 'trackingNumber' => $tracking], ['id' => $id], true);
                q("UPDATE `OrderItem` SET fulfillmentStatus = 'SHIPPED' WHERE orderId = ? AND format = 'HARDCOPY'", [$id]);
            });
            try {
                $emailSent = (bool) send_shipping_update($order['email'], $order['user']['name'] ?? '', $order['orderNumber'], array_column($printed, 'title'), $tracking);
            } catch (Throwable $e) {
                error_log('[kairos email] shipping update failed: ' . $e->getMessage());
                $emailSent = false;
            }
            break;

        case 'unship':
            if ($order['status'] !== 'SHIPPED') err('Only a shipped order can be moved back.');
            transaction(function () use ($id) {
                update('Order', ['status' => 'CONFIRMED', 'shippedAt' => null], ['id' => $id], true);
                q("UPDATE `OrderItem` SET fulfillmentStatus = 'SHIPPING' WHERE orderId = ? AND format = 'HARDCOPY'", [$id]);
            });
            break;

        case 'deliver':
            if ($order['status'] !== 'SHIPPED') err('Mark the order as shipped first.');
            transaction(function () use ($id) {
                update('Order', ['status' => 'DELIVERED'], ['id' => $id], true);
                q("UPDATE `OrderItem` SET fulfillmentStatus = 'DELIVERED' WHERE orderId = ? AND format = 'HARDCOPY'", [$id]);
            });
            break;

        case 'cancel':
            if ($order['status'] === 'CANCELLED') err('This order is already cancelled.');
            transaction(function () use ($id, $order) {
                update('Order', ['status' => 'CANCELLED'], ['id' => $id], true);
                // Stock is only taken when an order is paid, so only paid, unshipped orders give it back.
                if ($order['paymentStatus'] === 'PAID' && !in_array($order['status'], ['SHIPPED', 'DELIVERED'], true)) {
                    foreach (all("SELECT variantId, quantity FROM `OrderItem` WHERE orderId = ? AND format = 'HARDCOPY' AND variantId IS NOT NULL", [$id]) as $i) {
                        q('UPDATE `BookVariant` SET stock = stock + ? WHERE id = ?', [$i['quantity'], $i['variantId']]);
                    }
                }
            });
            break;

        default:
            $data = [];
            if (is_string($b['adminNote'] ?? null)) $data['adminNote'] = mb_substr($b['adminNote'], 0, 2000);
            if (is_string($b['trackingNumber'] ?? null)) $data['trackingNumber'] = mb_substr(trim($b['trackingNumber']), 0, 100);
            if (!$data) err('Nothing to update');
            update('Order', $data, ['id' => $id], true);
    }

    $updated = admin_load_order($id);
    $out = ['order' => $updated, 'group' => $updated ? order_group_of($updated) : null];
    if ($emailSent !== null) $out['emailSent'] = $emailSent;
    ok($out);
});

/**
 * Asks Paystack whether an unpaid order was actually paid. If a successful payment for the full
 * amount is found, the order is marked paid and the books are released, as at checkout.
 */
route('POST', '/admin/orders/{id}/check-payment', function (array $p) {
    require_admin();
    $order = one('SELECT id, total, createdAt, paymentStatus FROM `Order` WHERE id = ?', [$p['id']]);
    if (!$order) err('Order not found', 404);
    if ($order['paymentStatus'] === 'PAID') ok(['found' => true, 'alreadyPaid' => true]);

    try {
        $payment = paystack_find_payment($order['id'], $order['createdAt']);
    } catch (RuntimeException $e) {
        err($e->getMessage() ?: "Couldn't reach Paystack. Try again in a minute.", 502);
    }
    if (!$payment) ok(['found' => false]);
    if ($payment['amount'] < (int) round($order['total'] * 100)) {
        ok(['found' => true, 'paid' => false, 'message' => 'Paystack received ₦' . number_format($payment['amount'] / 100) . ', less than the order total. Contact the customer before releasing the books.']);
    }
    fulfil_paid_order($order['id'], $payment['reference']);
    ok(['found' => true, 'paid' => true, 'reference' => $payment['reference']]);
});

/** Small counts for the admin sidebar: orders to ship, books, books missing a PDF, unanswered messages. */
route('GET', '/admin/counts', function () {
    require_admin();
    ok([
        'toShip' => count_orders(order_group_sql('ship')),
        'books' => (int) scalar('SELECT COUNT(*) FROM `Book`'),
        'missingPdf' => (int) scalar('SELECT COUNT(*) FROM `Book` b WHERE b.published = 1 AND ' . MISSING_PDF_SQL),
        'unanswered' => (int) scalar('SELECT COUNT(*) FROM `ContactInquiry` WHERE replied = 0'),
    ]);
});

/** Admin home: what needs doing, plus sales for the chosen period (7 = last 7 days, 30 = last 30 days, year = this year). */
route('GET', '/admin', function () {
    require_admin();
    $period = query('period', '30');
    $today = today_utc();
    $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    $year = (int) $today->format('Y');

    if ($period === 'year') {
        $from = $today->setDate($year, 1, 1);
        $prevFrom = $today->setDate($year - 1, 1, 1);
        $prevTo = $today->setDate($year - 1, (int) $today->format('n'), (int) $today->format('j') + 1);
    } else {
        $days = $period === '7' ? 7 : 30;
        $from = $today->modify('-' . ($days - 1) . ' days');
        $prevFrom = $from->modify("-$days days");
        $prevTo = $from;
    }

    $sales = function (string $cond, array $params): array {
        $orders = all('SELECT o.id, o.createdAt, o.total FROM `Order` o WHERE ' . SALE_SQL . " AND $cond", $params);
        if (!$orders) return [];
        $ids = array_column($orders, 'id');
        $items = group_by(all('SELECT orderId, bookId, title, price, quantity, format FROM `OrderItem` WHERE orderId IN (' . placeholders(count($ids)) . ')', $ids), 'orderId');
        foreach ($orders as &$o) $o['items'] = $items[$o['id']] ?? [];
        return $orders;
    };
    $current = $sales('o.createdAt >= ?', [db_date($from)]);
    $previous = $sales('o.createdAt >= ? AND o.createdAt < ?', [db_date($prevFrom), db_date($prevTo)]);

    $sum = function (array $orders): array {
        $revenue = 0.0; $softcopies = 0; $printed = 0;
        foreach ($orders as $o) {
            $revenue += $o['total'];
            foreach ($o['items'] as $i) {
                if ($i['format'] === 'HARDCOPY') $printed += $i['quantity'];
                else $softcopies += $i['quantity'];
            }
        }
        return ['revenue' => $revenue, 'orders' => count($orders), 'softcopies' => $softcopies, 'printed' => $printed];
    };

    // Revenue per day (or per month for "This year").
    $series = [];
    if ($period === 'year') {
        for ($m = 1; $m <= (int) $today->format('n'); $m++) {
            $value = 0.0;
            foreach ($current as $o) if ((int) substr($o['createdAt'], 5, 2) === $m) $value += $o['total'];
            $series[] = ['label' => $today->setDate($year, $m, 1)->format('M'), 'value' => $value];
        }
    } else {
        for ($d = 0; $d < $days; $d++) {
            $start = $from->modify("+$d days");
            $startIso = $start->format('Y-m-d');
            $value = 0.0;
            foreach ($current as $o) if (substr($o['createdAt'], 0, 10) === $startIso) $value += $o['total'];
            $series[] = ['label' => $start->format('j M'), 'value' => $value];
        }
    }

    // Best sellers by copies sold in the period.
    $byBook = [];
    foreach ($current as $o) foreach ($o['items'] as $i) {
        $byBook[$i['bookId']] ??= ['bookId' => $i['bookId'], 'title' => $i['title'], 'sold' => 0, 'revenue' => 0.0];
        $byBook[$i['bookId']]['sold'] += $i['quantity'];
        $byBook[$i['bookId']]['revenue'] += $i['price'] * $i['quantity'];
    }
    usort($byBook, fn($a, $b) => $b['sold'] <=> $a['sold']);
    $top = array_slice(array_values($byBook), 0, 5);
    $covers = $top ? index_by(all('SELECT id, imageUrl, slug FROM `Book` WHERE id IN (' . placeholders(count($top)) . ')', array_column($top, 'bookId')), 'id') : [];
    $bestSellers = array_map(fn($t) => $t + ['imageUrl' => $covers[$t['bookId']]['imageUrl'] ?? '', 'slug' => $covers[$t['bookId']]['slug'] ?? ''], $top);

    $latest = all('SELECT id, orderNumber, email, total, status, paymentStatus, createdAt, userId FROM `Order` ORDER BY createdAt DESC LIMIT 5');
    $latestIds = array_column($latest, 'id');
    $latestItems = $latestIds ? group_by(all('SELECT orderId, format, quantity FROM `OrderItem` WHERE orderId IN (' . placeholders(count($latestIds)) . ')', $latestIds), 'orderId') : [];
    $names = $latest ? index_by(all('SELECT id, name FROM `User` WHERE id IN (' . placeholders(count($latest)) . ')', array_column($latest, 'userId')), 'id') : [];
    $latest = array_map(function ($o) use ($latestItems, $names) {
        $o['user'] = isset($names[$o['userId']]) ? ['name' => $names[$o['userId']]['name']] : null;
        $o['items'] = array_map(fn($i) => ['format' => $i['format'], 'quantity' => $i['quantity']], $latestItems[$o['id']] ?? []);
        unset($o['userId']);
        return $o;
    }, $latest);

    $oldest = one('SELECT createdAt FROM `ContactInquiry` WHERE replied = 0 ORDER BY createdAt ASC LIMIT 1');

    ok([
        'attention' => [
            'toShip' => count_orders(order_group_sql('ship')),
            'unpaid' => count_orders(order_group_sql('payment') . ' AND o.createdAt >= ?', [db_date($now->modify('-14 days'))]),
            'missingPdf' => (int) scalar('SELECT COUNT(*) FROM `Book` b WHERE b.published = 1 AND ' . MISSING_PDF_SQL),
            'unanswered' => (int) scalar('SELECT COUNT(*) FROM `ContactInquiry` WHERE replied = 0'),
            'oldestUnansweredAt' => $oldest['createdAt'] ?? null,
            'lowStock' => (int) scalar("SELECT COUNT(*) FROM `BookVariant` v JOIN `Book` b ON b.id = v.bookId WHERE v.format = 'HARDCOPY' AND v.stock <= 5 AND b.published = 1"),
        ],
        'stats' => ['current' => $sum($current), 'previous' => $sum($previous)],
        'series' => $series,
        'latest' => $latest,
        'bestSellers' => $bestSellers,
    ]);
});
