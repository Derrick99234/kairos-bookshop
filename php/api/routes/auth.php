<?php
declare(strict_types=1);

// Who is signed in on this browser.
route('GET', '/auth/session', function () {
    $u = current_user();
    ok(['user' => $u ? public_user($u) : null]);
});

route('POST', '/auth/signin', function () {
    $b = body();
    $email = strtolower(str_field($b, 'email'));
    $password = is_string($b['password'] ?? null) ? $b['password'] : '';
    if (!is_email($email)) err('Invalid email address');
    if ($password === '') err('Password is required');

    $user = one('SELECT * FROM `User` WHERE email = ?', [$email]);
    if (!$user || !check_password($password, (string) $user['password'])) err('Invalid email or password', 401);

    login_user($user);
    ok(['user' => public_user($user)]);
});

route('POST', '/auth/signout', function () {
    logout_user();
    ok(['ok' => true]);
});

route('POST', '/auth/signup', function () {
    $b = body();
    $name = str_field($b, 'name');
    $email = strtolower(str_field($b, 'email'));
    $phone = str_field($b, 'phone');
    $password = is_string($b['password'] ?? null) ? $b['password'] : '';

    if (mb_strlen($name) < 2) err('Name must be at least 2 characters');
    if (!is_email($email)) err('Invalid email address');
    if (strlen($password) < 8) err('Password must be at least 8 characters');
    if (scalar('SELECT 1 FROM `User` WHERE email = ?', [$email])) err('Email already registered', 409);

    $user = transaction(function () use ($name, $email, $phone, $password) {
        $id = insert('User', ['name' => $name, 'email' => $email, 'password' => hash_password($password), 'phone' => $phone], true);
        insert('Cart', ['userId' => $id], true);
        return one('SELECT * FROM `User` WHERE id = ?', [$id]);
    });

    // Not signed in here: the sign-up page sends people on to "Your account is ready. Sign in to continue."
    ok(['id' => $user['id'], 'name' => $user['name'], 'email' => $user['email']], 201);
});

route('POST', '/auth/forgot-password', function () {
    $email = strtolower(str_field(body(), 'email'));
    if (!is_email($email)) err('Invalid email address');
    $done = ['message' => 'If the email exists, a reset link has been sent.'];

    // Same answer whether or not the account exists, so nobody can find out who has one.
    if (!scalar('SELECT 1 FROM `User` WHERE email = ?', [$email])) ok($done);

    $token = bin2hex(random_bytes(32));
    q('INSERT INTO `VerificationToken` (identifier, token, expires) VALUES (?, ?, ?)', [$email, $token, now_db(3600)]);
    try {
        send_password_reset_email($email, $token);
    } catch (Throwable $e) {
        error_log('[kairos email] password reset failed: ' . $e->getMessage());
    }
    ok($done);
});

route('POST', '/auth/reset-password', function () {
    $b = body();
    $token = str_field($b, 'token');
    $password = is_string($b['password'] ?? null) ? $b['password'] : '';
    if ($token === '' || strlen($password) < 8) err('Invalid request');

    $record = one('SELECT * FROM `VerificationToken` WHERE token = ? AND expires >= ?', [$token, now_db()]);
    if (!$record) err('Invalid or expired token', 400);

    transaction(function () use ($record, $password) {
        update('User', ['password' => hash_password($password)], ['email' => $record['identifier']], true);
        q('DELETE FROM `VerificationToken` WHERE identifier = ? AND token = ?', [$record['identifier'], $record['token']]);
    });

    ok(['message' => 'Password reset successfully']);
});

/* ---------- Google sign-in ---------- */

const GOOGLE_STATE_COOKIE = 'kairos_oauth';

function google_redirect_uri(): string
{
    // Same address the old NextAuth setup registered in Google Cloud Console.
    return app_url('/api/auth/callback/google');
}

route('GET', '/auth/signin/google', function () {
    if (!config('google_client_id') || !config('google_client_secret')) redirect('/signin?error=google_not_configured');

    $nonce = b64url(random_bytes(16));
    $state = sign(['r' => safe_return_path(query('callbackUrl'), '/account'), 'n' => $nonce, 'exp' => time() + 600]);
    set_cookie(GOOGLE_STATE_COOKIE, $nonce, time() + 600);

    redirect('https://accounts.google.com/o/oauth2/v2/auth?' . http_build_query([
        'client_id' => config('google_client_id'),
        'redirect_uri' => google_redirect_uri(),
        'response_type' => 'code',
        'scope' => 'openid email profile',
        'state' => $state,
        'prompt' => 'select_account',
    ]));
});

route('GET', '/auth/callback/google', function () {
    $fail = fn(string $why) => redirect('/signin?error=' . rawurlencode($why));

    $state = unsign(query('state'));
    $nonce = $_COOKIE[GOOGLE_STATE_COOKIE] ?? '';
    set_cookie(GOOGLE_STATE_COOKIE, '', time() - 3600);
    if (!$state || !is_string($nonce) || !hash_equals((string) ($state['n'] ?? ''), $nonce)) $fail('google_state');
    if (query('code') === '') $fail('google_cancelled');

    [$status, $tokens] = http_json('POST', 'https://oauth2.googleapis.com/token', ['Content-Type: application/x-www-form-urlencoded'], [
        'code' => query('code'),
        'client_id' => config('google_client_id'),
        'client_secret' => config('google_client_secret'),
        'redirect_uri' => google_redirect_uri(),
        'grant_type' => 'authorization_code',
    ]);
    if ($status !== 200 || empty($tokens['access_token'])) $fail('google_token');

    [$status, $info] = http_json('GET', 'https://openidconnect.googleapis.com/v1/userinfo', ['Authorization: Bearer ' . $tokens['access_token']]);
    if ($status !== 200 || empty($info['sub']) || empty($info['email']) || empty($info['email_verified'])) $fail('google_profile');

    $sub = (string) $info['sub'];
    $email = strtolower((string) $info['email']);

    $user = transaction(function () use ($sub, $email, $info) {
        $userId = scalar('SELECT userId FROM `Account` WHERE provider = ? AND providerAccountId = ?', ['google', $sub]);
        if (!$userId) {
            $userId = scalar('SELECT id FROM `User` WHERE email = ?', [$email]);
            if (!$userId) {
                // No password: this account can only sign in with Google until a password is set by "forgot password".
                $userId = insert('User', [
                    'name' => (string) ($info['name'] ?? explode('@', $email)[0]),
                    'email' => $email,
                    'password' => '',
                    'image' => (string) ($info['picture'] ?? ''),
                ], true);
                insert('Cart', ['userId' => $userId], true);
            }
            insert('Account', ['userId' => $userId, 'type' => 'oidc', 'provider' => 'google', 'providerAccountId' => $sub]);
        }
        return one('SELECT * FROM `User` WHERE id = ?', [$userId]);
    });

    login_user($user);
    redirect(safe_return_path((string) ($state['r'] ?? '/account'), '/account'));
});
