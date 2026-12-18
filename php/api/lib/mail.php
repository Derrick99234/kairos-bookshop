<?php
declare(strict_types=1);

/*
 * Email over SMTP, with no libraries (so the site runs from a zip).
 * Settings come from the admin settings page first, then config.php.
 * Port 465 uses SSL from the start; other ports switch to TLS (STARTTLS) when the server offers it.
 */

/** The mail settings, or null when no server is set up. */
function mail_settings(): ?array
{
    $keys = ['smtpHost', 'smtpPort', 'smtpUser', 'smtpPass', 'smtpFrom'];
    $map = [];
    foreach (all('SELECT `key`, value FROM `StoreSetting` WHERE `key` IN (' . placeholders(count($keys)) . ')', $keys) as $r) $map[$r['key']] = $r['value'];

    $s = [
        'host' => ($map['smtpHost'] ?? '') ?: (string) config('smtp_host', ''),
        'port' => (int) (($map['smtpPort'] ?? '') ?: config('smtp_port', 587)),
        'user' => ($map['smtpUser'] ?? '') ?: (string) config('smtp_user', ''),
        'pass' => ($map['smtpPass'] ?? '') ?: (string) config('smtp_pass', ''),
        'from' => ($map['smtpFrom'] ?? '') ?: (string) config('smtp_from', 'noreply@kairosbookshop.org'),
    ];
    if ($s['host'] === '' || $s['user'] === '' || $s['pass'] === '') return null;
    if ($s['port'] <= 0) $s['port'] = 587;
    return $s;
}

/** "Kairos Bookshop <info@x.org>" → "info@x.org"; a bare address is returned as is. */
function mail_address(string $from): string
{
    return preg_match('/<([^>]+)>/', $from, $m) ? trim($m[1]) : trim($from);
}

/** Removes line breaks so a value can't add extra email headers. */
function mail_header_safe(string $v): string
{
    return trim(str_replace(["\r", "\n"], ' ', $v));
}

/** Encodes a header value that may contain non-English characters. */
function mail_encode_header(string $v): string
{
    return preg_match('/[^\x20-\x7E]/', $v) ? '=?UTF-8?B?' . base64_encode($v) . '?=' : $v;
}

/** Encodes the display name of a "Name <address>" value. */
function mail_encode_mailbox(string $v): string
{
    if (!preg_match('/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/', $v, $m)) return $v;
    $name = trim($m[1]);
    return $name === '' ? "<{$m[2]}>" : mail_encode_header($name) . " <{$m[2]}>";
}

/**
 * Sends one HTML email. Returns false when no mail server is set up; throws when sending fails
 * (with the server's reply, so the admin's "send test email" shows what went wrong).
 */
function send_mail(string $to, string $subject, string $html, ?string $replyTo = null, ?array $settings = null): bool
{
    $s = $settings ?? mail_settings();
    if (!$s) return false;

    $to = mail_header_safe($to);
    if (!is_email($to)) throw new RuntimeException("Invalid recipient address: $to");
    $from = mail_header_safe($s['from']);
    $fromAddr = mail_address($from);
    $host = parse_url((string) config('app_url'), PHP_URL_HOST) ?: 'localhost';

    $headers = [
        'Date: ' . date(DATE_RFC2822),
        'From: ' . mail_encode_mailbox($from),
        'To: ' . $to,
        'Subject: ' . mail_encode_header(mail_header_safe($subject)),
        'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $host . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    if ($replyTo) $headers[] = 'Reply-To: ' . mail_encode_mailbox(mail_header_safe($replyTo));
    $message = implode("\r\n", $headers) . "\r\n\r\n" . rtrim(chunk_split(base64_encode($html), 76, "\r\n"));

    smtp_deliver($s, $fromAddr, $to, $message);
    return true;
}

/** Talks SMTP to the configured server and hands over one message. */
function smtp_deliver(array $s, string $fromAddr, string $to, string $message): void
{
    $ssl = $s['port'] === 465;
    $context = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'SNI_enabled' => true]]);
    $sock = @stream_socket_client(($ssl ? 'ssl://' : 'tcp://') . $s['host'] . ':' . $s['port'], $errno, $errstr, 20, STREAM_CLIENT_CONNECT, $context);
    if (!$sock) throw new RuntimeException("Can't reach the mail server {$s['host']}:{$s['port']} ($errstr)");
    stream_set_timeout($sock, 30);

    // Reads a reply (possibly several lines) and checks its code.
    $expect = function (array $codes) use ($sock): string {
        $reply = '';
        while (($line = fgets($sock, 1024)) !== false) {
            $reply .= $line;
            if (strlen($line) < 4 || $line[3] === ' ') break;
        }
        $code = (int) substr($reply, 0, 3);
        if (!in_array($code, $codes, true)) throw new RuntimeException('Mail server said: ' . trim($reply ?: 'no reply'));
        return $reply;
    };
    $send = function (string $cmd, array $codes) use ($sock, $expect): string {
        fwrite($sock, $cmd . "\r\n");
        return $expect($codes);
    };

    try {
        $expect([220]);
        $ehloName = parse_url((string) config('app_url'), PHP_URL_HOST) ?: 'localhost';
        $caps = $send("EHLO $ehloName", [250]);

        if (!$ssl && stripos($caps, 'STARTTLS') !== false) {
            $send('STARTTLS', [220]);
            if (!stream_socket_enable_crypto($sock, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
                throw new RuntimeException('Could not start a secure connection to the mail server');
            }
            $caps = $send("EHLO $ehloName", [250]);
        }

        if (stripos($caps, 'AUTH') !== false && preg_match('/AUTH[ =][^\r\n]*\bPLAIN\b/i', $caps)) {
            $send('AUTH PLAIN ' . base64_encode("\0{$s['user']}\0{$s['pass']}"), [235]);
        } else {
            $send('AUTH LOGIN', [334]);
            $send(base64_encode($s['user']), [334]);
            $send(base64_encode($s['pass']), [235]);
        }

        $send("MAIL FROM:<$fromAddr>", [250]);
        $send("RCPT TO:<$to>", [250, 251]);
        $send('DATA', [354]);
        // Lines starting with "." must be doubled so they aren't read as the end of the message.
        $body = preg_replace('/^\./m', '..', $message);
        $send($body . "\r\n.", [250]);
        $send('QUIT', [221]);
    } finally {
        fclose($sock);
    }
}

/* ---------- Templates ---------- */

function esc(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function naira(float $n): string
{
    return '₦' . number_format($n, 2);
}

/** Simple branded wrapper shared by the admin-triggered emails. $body must already be safe HTML. */
function mail_layout(string $heading, string $body): string
{
    $url = app_url();
    $short = preg_replace('#^https?://#', '', $url);
    return '<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f8f7fc;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;color:#1a1830">
<table style="width:100%;max-width:600px;margin:0 auto;padding:32px 16px"><tr><td style="background:#ffffff;border:1px solid #e4e1f0;border-radius:16px;padding:32px">
<p style="margin:0 0 20px;font-weight:800;font-size:20px;line-height:0.9"><span style="color:#b7141e;font-style:italic">KAIROS</span><br><span style="color:#311fa4;font-size:10px;letter-spacing:0.21em">BOOKSHOP</span></p>
<h1 style="margin:0 0 16px;font-size:22px;color:#1a1830">' . esc($heading) . '</h1>
' . $body . '
<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #e4e1f0;font-size:13px;color:#5f5b78">Kairos Bookshop · <a href="' . esc($url) . '" style="color:#311fa4">' . esc($short) . '</a></p>
</td></tr></table></body></html>';
}

function send_password_reset_email(string $to, string $token): bool
{
    $resetUrl = app_url('/reset-password?token=' . rawurlencode($token));
    return send_mail($to, 'Reset your password', mail_layout('Reset your password', '
<p style="margin:0;font-size:15px;line-height:1.6">Someone asked to reset the password for this email address. If it was you, choose a new password below. The link works for one hour.</p>
<p style="margin:20px 0 0"><a href="' . esc($resetUrl) . '" style="display:inline-block;background:#311fa4;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Choose a new password</a></p>
<p style="margin:20px 0 0;font-size:14px;color:#5f5b78">If you didn\'t ask for this, you can ignore this email: your password stays the same.</p>'));
}

/** The receipt sent when an order is paid: download buttons for softcopies, a list for printed copies. */
function send_order_confirmation(string $to, string $orderNumber): bool
{
    if (!mail_settings()) return false;
    $url = app_url();
    $order = one('SELECT * FROM `Order` WHERE orderNumber = ?', [$orderNumber]);
    $subject = "Order Confirmed — #$orderNumber";
    if (!$order) return send_mail($to, $subject, '<p>Your order <strong>#' . esc($orderNumber) . '</strong> has been confirmed.</p>');

    $items = all('SELECT * FROM `OrderItem` WHERE orderId = ?', [$order['id']]);
    $soft = array_filter($items, fn($i) => $i['format'] !== 'HARDCOPY');
    $hard = array_filter($items, fn($i) => $i['format'] === 'HARDCOPY');

    $softHtml = '';
    if ($soft) {
        $rows = '';
        foreach ($soft as $i) {
            $rows .= '<tr><td style="padding:10px 14px;background:#f8fafc;border-radius:8px;display:block;"><table style="width:100%;"><tr>
<td style="font-size:14px;color:#1e293b;font-weight:600;">' . esc($i['title']) . '</td>
<td style="text-align:right;width:120px;"><a href="' . esc($url . '/api/download/' . $i['id']) . '" style="display:inline-block;background:#E03636;color:#ffffff;padding:8px 20px;border-radius:6px;text-decoration:none;font-size:13px;font-weight:600;">Download</a></td>
</tr></table></td></tr>';
        }
        $softHtml = '<tr><td style="padding:0 0 20px 0;"><h3 style="margin:0 0 12px 0;font-size:16px;color:#1e293b;">📥 Your Digital Books Are Ready</h3><table style="width:100%;border-collapse:collapse;">' . $rows . '</table></td></tr>';
    }

    $hardHtml = '';
    if ($hard) {
        $rows = '';
        foreach ($hard as $i) {
            $rows .= '<tr><td style="padding:8px 0;border-bottom:1px solid #e2e8f0;font-size:14px;color:#475569;">' . esc($i['title']) . ' × ' . (int) $i['quantity'] . '</td>
<td style="padding:8px 0;border-bottom:1px solid #e2e8f0;font-size:14px;color:#475569;text-align:right;">' . naira($i['price'] * $i['quantity']) . '</td></tr>';
        }
        $hardHtml = '<tr><td style="padding:0 0 20px 0;"><h3 style="margin:0 0 12px 0;font-size:16px;color:#1e293b;">📦 Physical Books — Shipping Soon</h3><table style="width:100%;border-collapse:collapse;">' . $rows . '</table></td></tr>';
    }

    $shipping = $order['shipping'] > 0
        ? '<tr><td style="font-size:14px;color:#64748b;">Shipping</td><td style="text-align:right;font-size:14px;color:#1e293b;">' . naira($order['shipping']) . '</td></tr>'
        : '';

    $html = '<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;">
<table style="width:100%;max-width:600px;margin:0 auto;padding:40px 20px;"><tr><td style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
<table style="width:100%;">
<tr><td style="background:#E03636;padding:30px;text-align:center;"><h1 style="color:#ffffff;margin:0;font-size:24px;">Order Confirmed ✓</h1><p style="color:rgba(255,255,255,0.85);margin:8px 0 0 0;font-size:14px;">#' . esc($orderNumber) . '</p></td></tr>
<tr><td style="padding:30px;">
<p style="font-size:16px;color:#1e293b;margin:0 0 20px 0;">Thank you for your order! Your payment has been received successfully.</p>
' . $softHtml . $hardHtml . '
<table style="width:100%;border-top:2px solid #e2e8f0;padding-top:16px;">
<tr><td style="font-size:14px;color:#64748b;">Subtotal</td><td style="text-align:right;font-size:14px;color:#1e293b;">' . naira($order['subtotal']) . '</td></tr>
' . $shipping . '
<tr><td style="font-size:18px;font-weight:700;color:#1e293b;padding-top:8px;">Total</td><td style="text-align:right;font-size:18px;font-weight:700;color:#E03636;padding-top:8px;">' . naira($order['total']) . '</td></tr>
</table></td></tr>
<tr><td style="padding:20px 30px;background:#f8fafc;text-align:center;border-top:1px solid #e2e8f0;"><p style="font-size:13px;color:#94a3b8;margin:0;">Kairos Bookshop &mdash; Gospel Pillars Ministry<br><a href="' . esc($url) . '" style="color:#E03636;text-decoration:none;">' . esc($url) . '</a></p></td></tr>
</table></td></tr></table></body></html>';

    return send_mail($to, $subject, $html);
}

/** Tells the customer their printed books are on the way. Returns false if email isn't set up. */
function send_shipping_update(string $to, string $name, string $orderNumber, array $titles, string $tracking): bool
{
    $list = implode('', array_map(fn($t) => '<li style="margin:4px 0">' . esc((string) $t) . '</li>', $titles));
    $trackingHtml = $tracking !== '' ? '<p style="margin:16px 0 0;font-size:15px">Tracking number: <strong>' . esc($tracking) . '</strong></p>' : '';
    return send_mail($to, "Your books are on the way — #$orderNumber", mail_layout('Your books are on the way', '
<p style="margin:0;font-size:15px;line-height:1.6">Hi ' . esc($name ?: 'there') . ', your printed copy from order <strong>#' . esc($orderNumber) . '</strong> has been shipped.</p>
<ul style="margin:12px 0 0;padding-left:20px;font-size:15px">' . $list . '</ul>' . $trackingHtml . '
<p style="margin:20px 0 0"><a href="' . esc(app_url('/account/orders')) . '" style="display:inline-block;background:#311fa4;color:#ffffff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">View your order</a></p>'));
}

/** Emails a fresh download link for every softcopy the customer owns. $items: [['id', 'title'], …] */
function send_download_links(string $to, string $name, array $items): bool
{
    $rows = implode('', array_map(fn($i) => '<tr><td style="padding:10px 0;border-bottom:1px solid #efedf6;font-size:15px">' . esc($i['title']) . '</td>
<td style="padding:10px 0;border-bottom:1px solid #efedf6;text-align:right"><a href="' . esc(app_url('/api/download/' . $i['id'])) . '" style="color:#311fa4;font-weight:600;text-decoration:none">Download</a></td></tr>', $items));
    return send_mail($to, 'Your Kairos Bookshop downloads', mail_layout('Your books, ready to download', '
<p style="margin:0;font-size:15px;line-height:1.6">Hi ' . esc($name ?: 'there') . ', here are the softcopies in your library. Sign in with this email address to download them.</p>
<table style="width:100%;border-collapse:collapse;margin-top:16px">' . $rows . '</table>
<p style="margin:20px 0 0;font-size:14px;color:#5f5b78">You can also find them any time under My account → Library.</p>'));
}

/** Sends the admin's reply to a contact-form message. */
function send_contact_reply(string $to, string $name, string $reply, string $originalMessage): bool
{
    $paragraphs = implode('', array_map(
        fn($p) => '<p style="margin:0 0 12px;font-size:15px;line-height:1.6">' . nl2br($p, false) . '</p>',
        preg_split('/\n{2,}/', esc($reply)),
    ));
    $settings = mail_settings();
    return send_mail($to, 'Re: your message to Kairos Bookshop', mail_layout('Hi ' . ($name ?: 'there') . ',', $paragraphs . '
<p style="margin:20px 0 0;padding:12px 14px;background:#f8f7fc;border-radius:10px;font-size:13.5px;color:#5f5b78;line-height:1.5"><strong>Your message:</strong><br>' . nl2br(esc($originalMessage), false) . '</p>'), $settings['from'] ?? null);
}

/** Sends a short test email so the admin can check the mail settings. Throws the SMTP error if it fails. */
function send_test_email(string $to): void
{
    if (!mail_settings()) throw new RuntimeException('Add the mail server, username and password first.');
    send_mail($to, 'Test email from Kairos Bookshop', mail_layout('Email is working', '<p style="margin:0;font-size:15px;line-height:1.6">This test came from your bookshop\'s admin settings. Order receipts, download links and shipping updates will be sent the same way.</p>'));
}
