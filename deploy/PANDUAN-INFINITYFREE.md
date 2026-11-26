# Panduan Pasang di InfinityFree — FES Emergency Report v2.3

Paket `FES-Hosting-InfinityFree-v2.3.zip` sudah disesuaikan untuk InfinityFree (hosting gratis). Isinya:

| Bagian | Isi |
|---|---|
| **Website & aplikasi** | `index.html` (portal), `app.html` (aplikasi HP), `dashboard.html`, `admin.html`, ikon, font, service worker |
| **Backend** | folder `api/` (PHP 8 + MySQL): login, kode email, laporan, jadwal, admin |

## Fitur baru di v2.3

| Fitur | Keterangan |
|---|---|
| **GPS asli** | Rute berangkat dan pulang direkam dari GPS HP. Jarak dihitung dari posisi sebenarnya (lonjakan GPS yang tidak masuk akal disaring). Koordinat Start dan TKP tercatat, dan foto ikut menyimpan lokasinya. |
| **Peta interaktif** | Peta OpenStreetMap di layar respons (rute langsung terlihat) dan di Dashboard (titik lokasi kejadian). |
| **Unduh PDF & Excel** | ERR (PDF/Excel), Preliminary (PDF), riwayat laporan, dan dari Dashboard: rekap Excel, laporan PDF, data mentah CSV. |
| **Email laporan otomatis** | Preliminary dan ERR final dikirim ke alamat di Admin → Penerima laporan. |
| **Notifikasi** | Dispatch baru, Preliminary, ERR diajukan/disetujui/revisi, pengajuan tukar jaga, perubahan jadwal, jadwal terbit. |
| **Admin** | Impor akun dari Excel/CSV, tambah/hapus regu, retensi arsip, kepala laporan PDF, tahapan cepat, QR untuk memasang aplikasi. |

## Mengaktifkan notifikasi

- **Browser atau aplikasi yang dipasang dari browser** (Chrome Android, komputer, iPhone iOS 16.4+ lewat Tambahkan ke Layar Utama):
  1. Buka **Pengaturan akun → Notifikasi di perangkat ini → Aktifkan**.
  2. Izinkan saat diminta.
  3. Notifikasi tetap masuk walau aplikasi ditutup.
- **APK Android**: tombol yang sama mengaktifkan notifikasi Android. Notifikasi APK muncul selama aplikasi masih berjalan di latar belakang. Untuk notifikasi saat aplikasi benar-benar ditutup, pasang juga versi browser (Chrome → Instal aplikasi).

## Penerima email laporan

Di **Admin → Penerima laporan**, tulis alamat email pada baris *Preliminary* dan *ERR final*, misalnya `Supervisor FES (spv@perusahaan.co.id), hse@perusahaan.co.id`.

## Yang sudah disesuaikan untuk InfinityFree

- **Pemeriksaan keamanan InfinityFree** (cookie `__test` / "aes.js"): setiap permintaan API membawa cookie tersebut. Kalau cookie habis, halaman otomatis memuat ulang sendiri.
- **Service worker** tidak akan pernah menyimpan halaman pemeriksaan itu, dan aplikasi tetap bisa dibuka saat offline.
- **HTTPS**: aturan di `.htaccess` sudah memakai header proxy InfinityFree, jadi tidak terjadi redirect berulang.
- **Email**: fungsi `mail()` dimatikan di InfinityFree, jadi kode dikirim lewat **SMTP Gmail**.
- **Database**: host InfinityFree berbentuk `sqlXXX.infinityfree.com`, bukan `localhost`.
- **Aplikasi Android v2.3** membuka situs Anda langsung, supaya pemeriksaan InfinityFree berjalan seperti di browser.

---

## 1. Buat akun hosting

1. Daftar di **infinityfree.com**, lalu **Create Account**.
2. Pilih **subdomain gratis**, misalnya `fes-pomalaa.rf.gd`, atau sambungkan domain sendiri.
3. Catat dari **Account details** (klik *Show* pada password):
   - **Username**: `if0_XXXXXXXX`
   - **Password akun hosting**: dipakai untuk FTP dan database.

## 2. Pasang SSL (wajib)

HTTPS dibutuhkan untuk GPS, kamera, login, dan pemasangan aplikasi.

1. Di Client Area, buka akun Anda, lalu **Free SSL Certificates → New SSL Certificate**.
2. Pilih domain, ikuti verifikasi (biasanya otomatis untuk subdomain gratis), lalu **Install**.
3. Tunggu sampai `https://domain-anda` terbuka tanpa peringatan. Bisa memakan beberapa menit sampai beberapa jam.

## 3. Buat database MySQL

1. Buka **Control Panel → MySQL Databases**.
2. Buat database baru dengan nama `fes`. Hasilnya misalnya `if0_XXXXXXXX_fes`.
3. Catat dari halaman itu:

| Data | Contoh |
|---|---|
| **MySQL Host Name** | `sql123.infinityfree.com` |
| **Database** | `if0_XXXXXXXX_fes` |
| **Username** | `if0_XXXXXXXX` |
| **Password** | password akun hosting dari langkah 1 |

## 4. Siapkan email pengirim kode (Gmail)

1. Pakai akun Gmail khusus, misalnya `fes.pomalaa@gmail.com`.
2. Aktifkan **Verifikasi 2 Langkah** di akun Google tersebut.
3. Buka **Akun Google → Keamanan → Sandi aplikasi**, buat sandi baru, lalu catat **16 hurufnya**.

## 5. Unggah file

1. Ekstrak `FES-Hosting-InfinityFree-v2.3.zip` di komputer.
2. Buka **File Manager** (Online File Manager) atau pakai FTP (FileZilla):
   - Host: `ftpupload.net`
   - User: `if0_XXXXXXXX`
   - Password: password akun hosting
   - Port: `21`
3. Masuk ke folder **`htdocs`**, lalu **hapus file bawaan** `index2.html` (dan `default.php` kalau ada).
4. Unggah **seluruh isi** folder `htdocs` dari paket ke folder `htdocs` di hosting:
   - termasuk folder `api/`, `fonts/`, `icons/`;
   - termasuk file tersembunyi `.htaccess` (di FileZilla: *Server → Force showing hidden files*).

## 6. Isi konfigurasi

1. Di folder `htdocs/api/`, salin `config.sample.php` menjadi **`config.php`**.
2. Edit `config.php` dan isi:
   - `db_dsn`: ganti `sql123.infinityfree.com` dan `if0_12345678_fes` dengan data Anda.
   - `db_user` dan `db_pass`: username dan password akun hosting.
   - `mail_from` dan `smtp_user`: alamat Gmail.
   - `smtp_pass`: sandi aplikasi 16 huruf, tanpa spasi.
   - `install_key`: teks acak panjang buatan Anda sendiri.

> **Lebih aman (opsional):** simpan file itu sebagai **`fes-config.php` di folder paling atas akun**, sejajar dengan `htdocs` dan bukan di dalamnya. File di sana tidak bisa dibuka dari internet. API otomatis memakainya, jadi `api/config.php` boleh dihapus.

## 7. Pasang database

1. Buka `https://domain-anda/api/install.php`.
2. Isi **kunci pemasangan** (`install_key`) dan email asli **Admin FES**, lalu tekan **Pasang database**.
3. **Hapus `htdocs/api/install.php`** dari File Manager.
4. Cek: buka `https://domain-anda/api/index.php/health`. Hasilnya harus `{"ok":true,...,"db":true}`.

## 8. Mulai dipakai

| Untuk | Cara |
|---|---|
| **Web (Dashboard & Admin)** | Buka `https://domain-anda/`. Super Admin masuk dengan **C061138 / Fes12345**, memasukkan kode dari email, lalu wajib mengganti kata sandi. |
| **Aplikasi HP lewat browser** | Buka `https://domain-anda/app.html`, lalu **Instal aplikasi** (Chrome) atau **Tambahkan ke Layar Utama** (Safari iPhone). |
| **APK Android** | Pasang `FES-Report-v2.3.apk`, lalu isi alamat server `https://domain-anda` saat pertama dibuka. |

Setelah semuanya jalan, ganti email contoh setiap anggota di **Admin → Anggota & akses**.

---

## Pemecahan masalah

| Gejala | Penyebab & solusi |
|---|---|
| **Error 500** setelah unggah | Edit `htdocs/.htaccess`, hapus baris `Options -Indexes`, lalu simpan. |
| `/api/index.php/health` menampilkan *not_configured* | `config.php` belum ada atau namanya salah. |
| Health menampilkan *server_error* | Data database di `config.php` salah. Periksa host `sqlXXX…`, nama database, dan password. |
| Kode email tidak terkirim | Pastikan `smtp_pass` adalah **sandi aplikasi** Google (bukan sandi Gmail biasa) dan `mail_from` sama dengan `smtp_user`. |
| Halaman "memuat ulang" sekali saat dibuka | Normal. Itu pemeriksaan keamanan InfinityFree yang dilewati otomatis. |
| APK menampilkan "Server tidak bisa dibuka" | Periksa internet dan alamat server. Tekan **Ganti alamat server** bila alamatnya salah. |

## Batasan hosting gratis (penting)

- InfinityFree **tidak menjamin waktu aktif**, tidak punya dukungan resmi, dan membatasi pemakaian (sekitar 50.000 akses per hari serta batas CPU). Akun gratis juga bisa dinonaktifkan bila lama tidak dipakai.
- Untuk **sistem respons darurat yang dipakai sungguhan**, sebaiknya gunakan **hosting berbayar** (misalnya Hostinger, panduannya ada di `PANDUAN-HOSTINGER.md`). Paketnya sama, cukup ganti `config.php`.
- Gmail membatasi sekitar **500 email per hari**. Ini cukup untuk kode login, lupa kata sandi, dan laporan ke penerima.
- Peta memakai server OpenStreetMap dan butuh internet. Saat offline, rute tetap direkam, hanya latar petanya yang tidak tampil.
- Lakukan backup database secara berkala lewat **Control Panel → phpMyAdmin → Export**.
