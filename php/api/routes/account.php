<?php
declare(strict_types=1);

/* The signed-in customer's own profile, password and addresses. */

route('GET', '/account/profile', function () {
    $user = require_user();
    $providers = q('SELECT provider FROM `Account` WHERE userId = ?', [$user['id']])->fetchAll(PDO::FETCH_COLUMN);
    ok([
        'name' => $user['name'],
        'email' => $user['email'],
        'phone' => $user['phone'],
        'hasPassword' => $user['password'] !== '',
        'providers' => $providers,
    ]);
});

route('PATCH', '/account/profile', function () {
    $user = require_user();
    $b = body();
    $data = [];
    if (array_key_exists('name', $b)) {
        $name = str_field($b, 'name');
        if (mb_strlen($name) < 2) err('Name must be at least 2 characters');
        $data['name'] = $name;
    }
    if (array_key_exists('phone', $b)) $data['phone'] = str_field($b, 'phone');
    if ($data) update('User', $data, ['id' => $user['id']], true);
    $fresh = one('SELECT name, phone FROM `User` WHERE id = ?', [$user['id']]);
    ok(['name' => $fresh['name'], 'phone' => $fresh['phone']]);
});

route('PATCH', '/account/password', function () {
    $user = require_user();
    $b = body();
    $current = is_string($b['currentPassword'] ?? null) ? $b['currentPassword'] : '';
    $new = is_string($b['newPassword'] ?? null) ? $b['newPassword'] : '';
    if ($current === '' || strlen($new) < 8) err('New password must be at least 8 characters');
    if (!check_password($current, (string) $user['password'])) err('Current password is incorrect');

    $hash = hash_password($new);
    update('User', ['password' => $hash], ['id' => $user['id']], true);
    // The new password logs out other devices; keep this one signed in.
    login_user(['id' => $user['id'], 'password' => $hash]);
    ok(['updated' => true]);
});

/* ---------- Addresses ---------- */

route('GET', '/account/addresses', function () {
    $user = require_user();
    ok(all('SELECT * FROM `Address` WHERE userId = ? ORDER BY isDefault DESC', [$user['id']]));
});

route('POST', '/account/addresses', function () {
    $user = require_user();
    $b = body();
    $street = str_field($b, 'street');
    $city = str_field($b, 'city');
    $state = str_field($b, 'state');
    if ($street === '' || $city === '' || $state === '') err('Street, city, and state are required');
    $isDefault = bool_field($b, 'isDefault');

    $id = transaction(function () use ($user, $b, $street, $city, $state, $isDefault) {
        if ($isDefault) update('Address', ['isDefault' => false], ['userId' => $user['id']]);
        return insert('Address', [
            'userId' => $user['id'],
            'label' => str_field($b, 'label') ?: 'Home',
            'street' => $street,
            'city' => $city,
            'state' => $state,
            'country' => str_field($b, 'country') ?: 'Nigeria',
            'isDefault' => $isDefault,
        ]);
    });
    ok(one('SELECT * FROM `Address` WHERE id = ?', [$id]), 201);
});

/** The address, only if it belongs to this user (404 otherwise). */
function own_address(string $userId, string $id): array
{
    $a = one('SELECT * FROM `Address` WHERE id = ?', [$id]);
    if (!$a || $a['userId'] !== $userId) err('Address not found', 404);
    return $a;
}

route('PATCH', '/account/addresses/{id}', function (array $p) {
    $user = require_user();
    own_address($user['id'], $p['id']);
    $b = body();

    $data = [];
    foreach (['label', 'street', 'city', 'state', 'country'] as $f) {
        if (array_key_exists($f, $b)) $data[$f] = str_field($b, $f);
    }
    foreach (['street', 'city', 'state'] as $f) {
        if (isset($data[$f]) && $data[$f] === '') err('Street, city, and state are required');
    }
    if (array_key_exists('isDefault', $b)) $data['isDefault'] = bool_field($b, 'isDefault');

    transaction(function () use ($user, $p, $data) {
        if (!empty($data['isDefault'])) update('Address', ['isDefault' => false], ['userId' => $user['id']]);
        if ($data) update('Address', $data, ['id' => $p['id']]);
    });
    ok(one('SELECT * FROM `Address` WHERE id = ?', [$p['id']]));
});

route('DELETE', '/account/addresses/{id}', function (array $p) {
    $user = require_user();
    own_address($user['id'], $p['id']);
    // Orders that used this address keep their data; the database clears their link (ON DELETE SET NULL).
    q('DELETE FROM `Address` WHERE id = ?', [$p['id']]);
    ok(['deleted' => true]);
});
