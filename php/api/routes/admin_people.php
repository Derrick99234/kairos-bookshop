<?php
declare(strict_types=1);

/* Admin: customers, contact messages, newsletter, settings and blog. */

/* ---------- Customers ---------- */

/** Paid orders per customer: [userId => ['orders' => n, 'spent' => total, 'lastOrderAt' => iso]]. */
function buyer_stats(): array
{
    $out = [];
    foreach (q('SELECT o.userId, COUNT(*) AS n, SUM(o.total) AS spent, MAX(o.createdAt) AS lastAt FROM `Order` o WHERE ' . SALE_SQL . ' GROUP BY o.userId')->fetchAll() as $r) {
        $out[$r['userId']] = ['orders' => (int) $r['n'], 'spent' => (float) $r['spent'], 'lastOrderAt' => $r['lastAt'] ? iso_date((string) $r['lastAt']) : null];
    }
    return $out;
}

/**
 * Customers with their paid orders and spend.
 * ?show=all|repeat|new|none &q= &page= &export=csv
 */
route('GET', '/admin/customers', function () {
    require_admin();
    [$page, $limit, $offset] = paging(20);
    $monthStart = db_date(today_utc()->modify('first day of this month'));
    $buyers = buyer_stats();
    $repeatIds = array_keys(array_filter($buyers, fn($b) => $b['orders'] >= 2));

    $where = ["u.role = 'CUSTOMER'"];
    $params = [];
    if (($q = query('q')) !== '') { $where[] = '(u.name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)'; array_push($params, like($q), like($q), like($q)); }
    $show = query('show', 'all');
    if ($show === 'repeat') {
        if (!$repeatIds) $where[] = '0 = 1';
        else { $where[] = 'u.id IN (' . placeholders(count($repeatIds)) . ')'; array_push($params, ...$repeatIds); }
    }
    if ($show === 'new') { $where[] = 'u.createdAt >= ?'; $params[] = $monthStart; }
    if ($show === 'none') $where[] = 'NOT EXISTS (SELECT 1 FROM `Order` o WHERE o.userId = u.id)';
    $whereSql = implode(' AND ', $where);

    $row = function (array $u) use ($buyers): array {
        $b = $buyers[$u['id']] ?? null;
        return $u + ['orders' => $b['orders'] ?? 0, 'spent' => $b['spent'] ?? 0, 'lastOrderAt' => $b['lastOrderAt'] ?? null];
    };
    $select = 'SELECT u.id, u.name, u.email, u.phone, u.createdAt FROM `User` u';

    if (query('export') === 'csv') {
        $users = array_map($row, all("$select WHERE $whereSql ORDER BY u.createdAt DESC LIMIT 10000", $params));
        send_csv('customers-' . gmdate('Y-m-d') . '.csv', ['Name', 'Email', 'Phone', 'Joined', 'Paid orders', 'Spent (NGN)', 'Last order'], array_map(fn($u) => [
            $u['name'], $u['email'], $u['phone'], substr($u['createdAt'], 0, 10), $u['orders'], $u['spent'], $u['lastOrderAt'] ? substr($u['lastOrderAt'], 0, 10) : '',
        ], $users));
    }

    $users = array_map($row, all("$select WHERE $whereSql ORDER BY u.createdAt DESC LIMIT $limit OFFSET $offset", $params));
    $total = (int) scalar("SELECT COUNT(*) FROM `User` u WHERE $whereSql", $params);
    $totalSpent = array_sum(array_column($buyers, 'spent'));

    ok([
        'customers' => $users,
        'total' => $total,
        'page' => $page,
        'pages' => pages_for($total, $limit),
        'stats' => [
            'totalCustomers' => (int) scalar("SELECT COUNT(*) FROM `User` WHERE role = 'CUSTOMER'"),
            'newThisMonth' => (int) scalar("SELECT COUNT(*) FROM `User` WHERE role = 'CUSTOMER' AND createdAt >= ?", [$monthStart]),
            'repeat' => count($repeatIds),
            'avgSpend' => $buyers ? (int) round($totalSpent / count($buyers)) : 0,
        ],
    ]);
});

route('POST', '/admin/customers', function () {
    require_admin();
    $b = body();
    $name = str_field($b, 'name');
    $email = strtolower(str_field($b, 'email'));
    $password = is_string($b['password'] ?? null) ? $b['password'] : '';
    if (mb_strlen($name) < 2) err('Name must be at least 2 characters');
    if (!is_email($email)) err('Invalid email address');
    if (strlen($password) < 8) err('Password must be at least 8 characters');
    if (scalar('SELECT 1 FROM `User` WHERE email = ?', [$email])) err('Email already registered', 409);

    $id = transaction(function () use ($name, $email, $password, $b) {
        $id = insert('User', ['name' => $name, 'email' => $email, 'password' => hash_password($password), 'phone' => str_field($b, 'phone'), 'role' => 'CUSTOMER'], true);
        insert('Cart', ['userId' => $id], true);
        return $id;
    });
    ok(['id' => $id, 'name' => $name, 'email' => $email], 201);
});

/** Softcopies a customer owns through paid orders (most recent order first). */
function owned_softcopies(string $userId): array
{
    return all(
        "SELECT oi.id, oi.title, oi.bookId FROM `OrderItem` oi JOIN `Order` o ON o.id = oi.orderId
          WHERE oi.format <> 'HARDCOPY' AND oi.fulfillmentStatus = 'DOWNLOADABLE' AND o.userId = ? AND " . SALE_SQL . '
          ORDER BY o.createdAt DESC',
        [$userId],
    );
}

/** One customer's profile: contact details, paid orders, spend, recent orders and softcopies owned. */
route('GET', '/admin/customers/{id}', function (array $p) {
    require_admin();
    $user = one('SELECT id, name, email, phone, createdAt FROM `User` WHERE id = ?', [$p['id']]);
    if (!$user) err('Customer not found', 404);
    $paid = one('SELECT COUNT(*) AS n, SUM(o.total) AS spent FROM `Order` o WHERE o.userId = ? AND ' . SALE_SQL, [$p['id']]);
    $recent = all('SELECT id, orderNumber, total, createdAt, status, paymentStatus FROM `Order` WHERE userId = ? ORDER BY createdAt DESC LIMIT 5', [$p['id']]);
    ok(['customer' => $user, 'orders' => (int) $paid['n'], 'spent' => (float) ($paid['spent'] ?? 0), 'recent' => $recent, 'library' => count(owned_softcopies($p['id']))]);
});

/** Emails the customer a download link for every softcopy they own (one per book). */
route('POST', '/admin/customers/{id}/resend-downloads', function (array $p) {
    require_admin();
    $user = one('SELECT name, email FROM `User` WHERE id = ?', [$p['id']]);
    if (!$user) err('Customer not found', 404);
    $perBook = [];
    foreach (owned_softcopies($p['id']) as $i) $perBook[$i['bookId']] ??= $i; // keep the most recent per book
    if (!$perBook) err("This customer doesn't own any softcopies yet.");
    try {
        $sent = send_download_links($user['email'], $user['name'], array_values($perBook));
    } catch (Throwable $e) {
        error_log('[kairos email] download links failed: ' . $e->getMessage());
        $sent = false;
    }
    if (!$sent) err("Email isn't set up yet. Add your mail server in Settings → Emails to customers.", 503);
    ok(['sent' => count($perBook), 'email' => $user['email']]);
});

/* ---------- Contact messages ---------- */

/** Contact-form messages. ?replied=true|false &q= &page= */
route('GET', '/admin/contact', function () {
    require_admin();
    [$page, $limit, $offset] = paging(30);
    $where = ['1 = 1'];
    $params = [];
    if (($q = query('q')) !== '') { $where[] = '(name LIKE ? OR email LIKE ? OR message LIKE ?)'; array_push($params, like($q), like($q), like($q)); }
    $replied = query('replied');
    if ($replied === 'true') $where[] = 'replied = 1';
    elseif ($replied === 'false') $where[] = 'replied = 0';
    $whereSql = implode(' AND ', $where);
    $order = $replied === 'false' ? 'ASC' : 'DESC';

    $total = (int) scalar("SELECT COUNT(*) FROM `ContactInquiry` WHERE $whereSql", $params);
    ok([
        'inquiries' => all("SELECT * FROM `ContactInquiry` WHERE $whereSql ORDER BY createdAt $order LIMIT $limit OFFSET $offset", $params),
        'total' => $total,
        'page' => $page,
        'pages' => pages_for($total, $limit),
        'counts' => [
            'waiting' => (int) scalar('SELECT COUNT(*) FROM `ContactInquiry` WHERE replied = 0'),
            'answered' => (int) scalar('SELECT COUNT(*) FROM `ContactInquiry` WHERE replied = 1'),
        ],
    ]);
});

/** Mark a message answered or waiting. Body: { replied: boolean } */
route('PATCH', '/admin/contact/{id}', function (array $p) {
    require_admin();
    $replied = body()['replied'] ?? null;
    if (!is_bool($replied)) err('Send replied: true or false');
    $row = one('SELECT id FROM `ContactInquiry` WHERE id = ?', [$p['id']]);
    if (!$row) err('Message not found', 404);
    update('ContactInquiry', ['replied' => $replied], ['id' => $p['id']]);
    ok(one('SELECT * FROM `ContactInquiry` WHERE id = ?', [$p['id']]));
});

/** Emails a reply to the sender and marks the message answered. Body: { message: string } */
route('POST', '/admin/contact/{id}', function (array $p) {
    require_admin();
    $message = body()['message'] ?? null;
    if (!is_string($message) || trim($message) === '') err('Write a reply first.');
    $inquiry = one('SELECT * FROM `ContactInquiry` WHERE id = ?', [$p['id']]);
    if (!$inquiry) err('Message not found', 404);
    try {
        $sent = send_contact_reply($inquiry['email'], $inquiry['name'], mb_substr(trim($message), 0, 10000), $inquiry['message']);
    } catch (Throwable $e) {
        error_log('[kairos email] contact reply failed: ' . $e->getMessage());
        $sent = false;
    }
    if (!$sent) err("Email isn't set up yet. Add your mail server in Settings → Emails to customers, or reply from your own inbox.", 503);
    update('ContactInquiry', ['replied' => true], ['id' => $p['id']]);
    ok(one('SELECT * FROM `ContactInquiry` WHERE id = ?', [$p['id']]));
});

/* ---------- Newsletter ---------- */

/**
 * Newsletter subscribers. ?show=subscribed|unsubscribed|all &q= &page=
 * ?emails=all returns every subscribed address (for "Copy all emails"); ?export=csv downloads the list.
 */
route('GET', '/admin/newsletter', function () {
    require_admin();
    if (query('emails') === 'all') {
        ok(['emails' => q('SELECT email FROM `NewsletterSubscriber` WHERE subscribed = 1 ORDER BY createdAt ASC')->fetchAll(PDO::FETCH_COLUMN)]);
    }
    $where = ['1 = 1'];
    $params = [];
    $show = query('show', 'subscribed');
    if ($show === 'subscribed') $where[] = 'subscribed = 1';
    if ($show === 'unsubscribed') $where[] = 'subscribed = 0';
    if (($q = query('q')) !== '') { $where[] = 'email LIKE ?'; $params[] = like($q); }
    $whereSql = implode(' AND ', $where);

    if (query('export') === 'csv') {
        $rows = all("SELECT * FROM `NewsletterSubscriber` WHERE $whereSql ORDER BY createdAt DESC", $params);
        send_csv('newsletter-' . gmdate('Y-m-d') . '.csv', ['Email', 'Signed up', 'Status'], array_map(fn($r) => [
            $r['email'], substr($r['createdAt'], 0, 10), $r['subscribed'] ? 'Subscribed' : 'Unsubscribed',
        ], $rows));
    }

    [$page, $limit, $offset] = paging(25);
    $total = (int) scalar("SELECT COUNT(*) FROM `NewsletterSubscriber` WHERE $whereSql", $params);
    $monthStart = db_date(today_utc()->modify('first day of this month'));
    ok([
        'subscribers' => all("SELECT * FROM `NewsletterSubscriber` WHERE $whereSql ORDER BY createdAt DESC LIMIT $limit OFFSET $offset", $params),
        'total' => $total,
        'page' => $page,
        'pages' => pages_for($total, $limit),
        'stats' => [
            'subscribed' => (int) scalar('SELECT COUNT(*) FROM `NewsletterSubscriber` WHERE subscribed = 1'),
            'unsubscribed' => (int) scalar('SELECT COUNT(*) FROM `NewsletterSubscriber` WHERE subscribed = 0'),
            'newThisMonth' => (int) scalar('SELECT COUNT(*) FROM `NewsletterSubscriber` WHERE subscribed = 1 AND createdAt >= ?', [$monthStart]),
        ],
    ]);
});

/** Subscribe or unsubscribe one address. Body: { subscribed: boolean } */
route('PATCH', '/admin/newsletter/{id}', function (array $p) {
    require_admin();
    $subscribed = body()['subscribed'] ?? null;
    if (!is_bool($subscribed)) err('Send subscribed: true or false');
    if (!scalar('SELECT 1 FROM `NewsletterSubscriber` WHERE id = ?', [$p['id']])) err('Subscriber not found', 404);
    update('NewsletterSubscriber', ['subscribed' => $subscribed], ['id' => $p['id']]);
    ok(one('SELECT * FROM `NewsletterSubscriber` WHERE id = ?', [$p['id']]));
});

/* ---------- Settings ---------- */

const SETTING_PLAIN_KEYS = ['paystackPublicKey', 'smtpHost', 'smtpPort', 'smtpUser', 'smtpFrom', 'gaTrackingId', 'fbPixelId'];
/** Never sent back to the browser. An empty value on save means "keep what's stored". */
const SETTING_SECRET_KEYS = ['paystackSecretKey', 'smtpPass'];
/** The password the old seed script gave the first admin account. */
const STARTER_PASSWORD = 'admin123';

route('GET', '/admin/settings', function () {
    $admin = require_admin();
    $keys = array_merge(SETTING_PLAIN_KEYS, SETTING_SECRET_KEYS);
    $map = [];
    foreach (all('SELECT `key`, value FROM `StoreSetting` WHERE `key` IN (' . placeholders(count($keys)) . ')', $keys) as $r) $map[$r['key']] = $r['value'];
    $secret = paystack_secret();

    $integrations = [];
    foreach (SETTING_PLAIN_KEYS as $k) $integrations[$k] = $map[$k] ?? '';
    $integrations['paystackSecretKeySet'] = $secret !== '';
    $integrations['paystackMode'] = str_starts_with($secret, 'sk_live') ? 'live' : (str_starts_with($secret, 'sk_test') ? 'test' : '');
    $integrations['smtpPassSet'] = ($map['smtpPass'] ?? '') !== '' || (string) config('smtp_pass', '') !== '';

    ok([
        'profile' => ['name' => $admin['name'], 'email' => $admin['email'], 'phone' => $admin['phone'], 'image' => $admin['image']],
        'usingStarterPassword' => check_password(STARTER_PASSWORD, (string) $admin['password']),
        'integrations' => $integrations,
        'pricing' => ['usdRate' => usd_rate()],
    ]);
});

route('PATCH', '/admin/settings', function () {
    $admin = require_admin();
    $b = body();

    $profile = is_array($b['profile'] ?? null) ? $b['profile'] : null;
    if ($profile) {
        $data = [];
        if (array_key_exists('email', $profile)) {
            $email = strtolower(trim((string) $profile['email']));
            if (!preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/', $email)) err('Enter a valid email address.');
            if (scalar('SELECT 1 FROM `User` WHERE email = ? AND id <> ?', [$email, $admin['id']])) err('Another account already uses that email.');
            $data['email'] = $email;
        }
        if (array_key_exists('name', $profile)) $data['name'] = trim((string) $profile['name']);
        if (array_key_exists('phone', $profile)) $data['phone'] = (string) $profile['phone'];
        if (array_key_exists('image', $profile)) $data['image'] = (string) $profile['image'];
        if ($data) update('User', $data, ['id' => $admin['id']], true);
    }

    $writes = [];
    $integrations = is_array($b['integrations'] ?? null) ? $b['integrations'] : null;
    if ($integrations) {
        foreach (SETTING_PLAIN_KEYS as $k) if (array_key_exists($k, $integrations)) $writes[$k] = trim((string) $integrations[$k]);
        foreach (SETTING_SECRET_KEYS as $k) {
            $v = $integrations[$k] ?? null;
            if (is_string($v) && trim($v) !== '') $writes[$k] = trim($v);
        }
    }
    $pricing = is_array($b['pricing'] ?? null) ? $b['pricing'] : null;
    if ($pricing && array_key_exists('usdRate', $pricing)) {
        $raw = str_replace(',', '', (string) $pricing['usdRate']);
        if (!is_numeric($raw) || (float) $raw < 0) err('Prices must be numbers of 0 or more.');
        if ((float) $raw <= 0) err('The exchange rate must be more than 0.');
        $writes['usdRate'] = (string) (0 + $raw);
    }
    foreach ($writes as $k => $v) set_setting($k, $v);
    ok(['message' => 'Saved']);
});

route('PUT', '/admin/settings/password', function () {
    $admin = require_admin_401();
    $b = body();
    $current = is_string($b['currentPassword'] ?? null) ? $b['currentPassword'] : '';
    $new = is_string($b['newPassword'] ?? null) ? $b['newPassword'] : '';
    if ($current === '' || $new === '') err('Both passwords are required');
    if (strlen($new) < 8) err('New password must be at least 8 characters');
    if ((string) $admin['password'] === '') err('User not found');
    if (!check_password($current, (string) $admin['password'])) err('Current password is incorrect');

    $hash = hash_password($new);
    update('User', ['password' => $hash], ['id' => $admin['id']], true);
    login_user(['id' => $admin['id'], 'password' => $hash]); // stay signed in on this device
    ok(['message' => 'Password updated']);
});

/** Sends a test email to the signed-in admin so they can check the mail settings. */
route('POST', '/admin/settings/test-email', function () {
    $admin = require_admin();
    try {
        send_test_email($admin['email']);
    } catch (Throwable $e) {
        err("The email didn't send: " . $e->getMessage(), 502);
    }
    ok(['sentTo' => $admin['email']]);
});

/* ---------- Blog ---------- */

/** Checks a blog post from the editor (all fields; missing ones get their defaults, as before). */
function parse_blog_post(array $b): array
{
    $title = str_field($b, 'title');
    $slug = str_field($b, 'slug');
    if ($title === '') err('Title is required');
    if ($slug === '') err('Slug is required');
    if (array_key_exists('published', $b) && !is_bool($b['published'])) err('published must be true or false');
    return [
        'title' => $title,
        'slug' => $slug,
        'excerpt' => is_string($b['excerpt'] ?? null) ? $b['excerpt'] : '',
        'content' => is_string($b['content'] ?? null) ? $b['content'] : '',
        'author' => is_string($b['author'] ?? null) ? $b['author'] : 'Dr. Isaiah Wealth',
        'category' => is_string($b['category'] ?? null) ? $b['category'] : 'General',
        'imageUrl' => is_string($b['imageUrl'] ?? null) ? $b['imageUrl'] : '',
        'published' => $b['published'] ?? true,
    ];
}

route('GET', '/admin/blog', function () {
    require_admin_401();
    [$page, $limit, $offset] = paging(20);
    $where = ['1 = 1'];
    $params = [];
    if (($q = query('q')) !== '') { $where[] = 'title LIKE ?'; $params[] = like($q); }
    if (($category = query('category')) !== '') { $where[] = 'category = ?'; $params[] = $category; }
    if (query('published') === 'true') $where[] = 'published = 1';
    elseif (query('published') === 'false') $where[] = 'published = 0';
    $whereSql = implode(' AND ', $where);

    $total = (int) scalar("SELECT COUNT(*) FROM `BlogPost` WHERE $whereSql", $params);
    ok([
        'posts' => all("SELECT * FROM `BlogPost` WHERE $whereSql ORDER BY createdAt DESC LIMIT $limit OFFSET $offset", $params),
        'total' => $total,
        'page' => $page,
        'pages' => pages_for($total, $limit),
        'counts' => [
            'all' => (int) scalar('SELECT COUNT(*) FROM `BlogPost`'),
            'live' => (int) scalar('SELECT COUNT(*) FROM `BlogPost` WHERE published = 1'),
            'drafts' => (int) scalar('SELECT COUNT(*) FROM `BlogPost` WHERE published = 0'),
        ],
    ]);
});

route('POST', '/admin/blog', function () {
    require_admin_401();
    $post = parse_blog_post(body());
    if (scalar('SELECT 1 FROM `BlogPost` WHERE slug = ?', [$post['slug']])) err('A post with this slug already exists');
    $id = insert('BlogPost', $post, true);
    ok(one('SELECT * FROM `BlogPost` WHERE id = ?', [$id]), 201);
});

/** One post, for the editor. */
route('GET', '/admin/blog/{id}', function (array $p) {
    require_admin_401();
    $post = one('SELECT * FROM `BlogPost` WHERE id = ?', [$p['id']]);
    if (!$post) err('Post not found', 404);
    ok($post);
});

route('PUT', '/admin/blog/{id}', function (array $p) {
    require_admin_401();
    $post = parse_blog_post(body());
    if (!scalar('SELECT 1 FROM `BlogPost` WHERE id = ?', [$p['id']])) err('Post not found', 404);
    if (scalar('SELECT 1 FROM `BlogPost` WHERE slug = ? AND id <> ?', [$post['slug'], $p['id']])) err('A post with this slug already exists');
    update('BlogPost', $post, ['id' => $p['id']], true);
    ok(one('SELECT * FROM `BlogPost` WHERE id = ?', [$p['id']]));
});

route('DELETE', '/admin/blog/{id}', function (array $p) {
    require_admin_401();
    if (!q('DELETE FROM `BlogPost` WHERE id = ?', [$p['id']])->rowCount()) err('Post not found', 404);
    ok(['deleted' => true]);
});
