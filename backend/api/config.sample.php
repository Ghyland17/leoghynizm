<?php
// Salin file ini menjadi config.php (di folder api/) lalu isi sesuai akun hosting Anda.
// Lebih aman lagi: simpan sebagai "fes-config.php" SATU TINGKAT DI ATAS folder htdocs/public_html
// (di luar jangkauan browser). Bila file itu ada, API memakainya dan config.php tidak diperlukan.
return [
    // ---------------- Database ----------------
    // InfinityFree: Control Panel → MySQL Databases. Contoh:
    //   host  = sql123.infinityfree.com        (BUKAN localhost)
    //   nama  = if0_12345678_fes
    //   user  = if0_12345678
    //   sandi = sandi akun hosting (vPanel password, lihat Account → Show password)
    // Hostinger: host biasanya "localhost", nama/user seperti u123456789_fes.
    'db_dsn'  => 'mysql:host=sql123.infinityfree.com;dbname=if0_12345678_fes;charset=utf8mb4',
    'db_user' => 'if0_12345678',
    'db_pass' => 'GANTI_DENGAN_SANDI_DATABASE',

    // Origin lain yang boleh memanggil API langsung (tidak diperlukan untuk website & APK v2.2).
    'allowed_origins' => [],

    // Di belakang proxy hosting (InfinityFree) alamat IP asli ada di header ini.
    // Dipakai hanya untuk batas percobaan per IP. Kosongkan ('') bila tidak yakin.
    'client_ip_header' => 'HTTP_X_FORWARDED_FOR',

    // ---------------- Email (kode login dua langkah & lupa kata sandi) ----------------
    // InfinityFree mematikan fungsi mail(); gunakan SMTP Gmail:
    //   1. Aktifkan Verifikasi 2 Langkah di akun Google.
    //   2. Buat "Sandi aplikasi" (Google Account → Keamanan → Sandi aplikasi) → 16 huruf.
    //   3. Isi smtp_user & mail_from dengan alamat Gmail, smtp_pass dengan sandi aplikasi itu.
    // Hostinger: smtp.hostinger.com port 465 dengan email domain Anda.
    'mail_driver'    => 'smtp',
    'mail_from'      => 'alamat.anda@gmail.com',
    'mail_from_name' => 'FES Emergency Report',
    'smtp_host'      => 'smtp.gmail.com',
    'smtp_port'      => 465,
    'smtp_secure'    => 'ssl',               // ssl (465) | tls (587)
    'smtp_user'      => 'alamat.anda@gmail.com',
    'smtp_pass'      => 'GANTI_DENGAN_SANDI_APLIKASI_16_HURUF',

    // Kunci sekali pakai untuk install.php. Ganti dengan teks acak panjang; hapus install.php setelah selesai.
    'install_key' => 'GANTI_DENGAN_KUNCI_ACAK_PANJANG',
];
