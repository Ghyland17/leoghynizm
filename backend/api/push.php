<?php
/* Web Push (RFC 8030 / 8291 / 8292) in plain PHP + OpenSSL: VAPID signing and aes128gcm payload encryption.
   Works on shared hosting without Composer. */
declare(strict_types=1);
if (!defined('FES')) { http_response_code(404); exit; }

function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s): string { return (string) base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }

/** Raw 65-byte P-256 public point -> PEM public key. */
function p256_pem(string $raw): string {
    $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $raw;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}
function p256_new(): array {
    $k = openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
    if (!$k) throw new RuntimeException('OpenSSL EC tidak tersedia');
    $d = openssl_pkey_get_details($k);
    openssl_pkey_export($k, $pem);
    return ['pem' => $pem, 'pub' => "\x04" . str_pad($d['ec']['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['ec']['y'], 32, "\0", STR_PAD_LEFT), 'key' => $k];
}
/** VAPID key pair kept in settings (created on first use). */
function vapid(): array {
    $v = setting('vapid');
    if (!$v || empty($v['pem']) || empty($v['pub'])) { $k = p256_new(); $v = ['pem' => $k['pem'], 'pub' => b64u($k['pub'])]; set_setting('vapid', $v); }
    return $v;
}
/** DER ECDSA signature -> raw r||s (64 bytes) for JWS ES256. */
function der_to_raw(string $der): string {
    $p = 2; if (ord($der[1]) & 0x80) $p += ord($der[1]) & 0x7f;
    $out = '';
    for ($i = 0; $i < 2; $i++) { $len = ord($der[$p + 1]); $int = substr($der, $p + 2, $len); $p += 2 + $len; $out .= str_pad(ltrim($int, "\0"), 32, "\0", STR_PAD_LEFT); }
    return $out;
}
function vapid_header(string $endpoint): string {
    $v = vapid(); $u = parse_url($endpoint);
    $aud = $u['scheme'] . '://' . $u['host'] . (isset($u['port']) ? ':' . $u['port'] : '');
    $h = b64u(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $c = b64u(json_encode(['aud' => $aud, 'exp' => time() + 12 * 3600, 'sub' => 'mailto:' . (cfg('mail_from') ?: 'admin@example.com')]));
    openssl_sign("$h.$c", $sig, openssl_pkey_get_private($v['pem']), OPENSSL_ALGO_SHA256);
    return 'vapid t=' . "$h.$c." . b64u(der_to_raw($sig)) . ', k=' . $v['pub'];
}
function hkdf_expand1(string $prk, string $info, int $len): string { return substr(hash_hmac('sha256', $info . "\x01", $prk, true), 0, $len); }
/** RFC 8291 aes128gcm encryption of $payload for one subscription. */
function push_encrypt(string $payload, string $uaPub, string $auth): string {
    $as = p256_new();
    $secret = openssl_pkey_derive(openssl_pkey_get_public(p256_pem($uaPub)), $as['key'], 32);
    if ($secret === false) throw new RuntimeException('ECDH gagal');
    $ikm = hkdf_expand1(hash_hmac('sha256', $secret, $auth, true), "WebPush: info\0" . $uaPub . $as['pub'], 32);
    $salt = random_bytes(16);
    $prk = hash_hmac('sha256', $ikm, $salt, true);
    $cek = hkdf_expand1($prk, "Content-Encoding: aes128gcm\0", 16);
    $nonce = hkdf_expand1($prk, "Content-Encoding: nonce\0", 12);
    $ct = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag);
    return $salt . pack('N', 4096) . chr(65) . $as['pub'] . $ct . $tag;
}
/** Send a notification to the users' subscriptions; expired ones are removed. Returns number delivered. */
function push_to(array $userIds, string $title, string $body, string $url = 'app.html', string $tag = 'fes'): int {
    $userIds = array_values(array_unique(array_filter($userIds)));
    if (!$userIds || !function_exists('openssl_pkey_derive')) return 0;
    $in = implode(',', array_fill(0, count($userIds), '?'));
    $subs = rows("SELECT * FROM push_subs WHERE user_id IN ($in) ORDER BY id DESC LIMIT 60", $userIds);
    if (!$subs) return 0;
    $payload = json_encode(['title' => mb_substr($title, 0, 80), 'body' => mb_substr($body, 0, 240), 'url' => $url, 'tag' => $tag], JSON_UNESCAPED_UNICODE);
    $ok = 0;
    foreach ($subs as $s) {
        try {
            $data = push_encrypt($payload, b64u_dec($s['p256dh']), b64u_dec($s['auth']));
            $code = http_post($s['endpoint'], $data, ['Content-Type: application/octet-stream', 'Content-Encoding: aes128gcm', 'TTL: 86400', 'Urgency: high', 'Authorization: ' . vapid_header($s['endpoint'])]);
            if ($code >= 200 && $code < 300) $ok++;
            elseif ($code === 404 || $code === 410) q('DELETE FROM push_subs WHERE id=?', [$s['id']]);
        } catch (Throwable $e) { error_log('FES push: ' . $e->getMessage()); }
    }
    return $ok;
}
function http_post(string $url, string $body, array $headers): int {
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4]);
        curl_exec($c); $code = (int) curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c); return $code;
    }
    $ctx = stream_context_create(['http' => ['method' => 'POST', 'header' => implode("\r\n", $headers), 'content' => $body, 'timeout' => 6, 'ignore_errors' => true]]);
    @file_get_contents($url, false, $ctx);
    return isset($http_response_header[0]) && preg_match('/\s(\d{3})\s/', $http_response_header[0], $m) ? (int) $m[1] : 0;
}
/** Users by role, for notifications. */
function users_with(array $roles): array {
    $in = implode(',', array_fill(0, count($roles), '?'));
    return array_column(rows("SELECT id FROM users WHERE status='active' AND rk IN ($in)", $roles), 'id');
}
