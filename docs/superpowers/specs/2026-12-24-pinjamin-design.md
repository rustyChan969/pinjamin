# Desain Produk & Arsitektur: pinjam.in (Tahap 1)

**Tanggal:** 2026-12-24  
**Status:** Siap Ditinjau (menunggu persetujuan sebelum penyusunan rencana implementasi)  
**Target Pengguna:** Mahasiswa Universitas Muhammadiyah Surakarta (`nim@student.ums.ac.id`)

---

## 1. Tujuan & Latar Belakang

**pinjam.in** adalah web app PWA (*Progressive Web App*) yang memudahkan mahasiswa UMS saling meminjam, mengembalikan, dan mendonasikan barang kebutuhan kampus (seperti perlengkapan kuliah, kabel/charger, payung, alat tulis, dsb.).

Visi jangka panjangnya adalah ekosistem peminjaman barang berbasis **loker pintar (hardware)** di kampus. Untuk memvalidasi kebiasaan pengguna dan mempercepat peluncuran tanpa terhambat pembuatan perangkat keras, pengembangan dibagi menjadi tiga tahap:

1. **Tahap 1 (fokus dokumen ini):** Full software, operasional **self-service** di 1 titik rak kampus, diakses dari HP masing-masing mahasiswa, dengan **login ringan** khusus email kampus UMS (`@student.ums.ac.id`) dan pengingat pengembalian otomatis lewat email.
2. **Tahap 2 / Mode Hybrid (roadmap):** Penambahan panel admin ringan untuk pengurus (moderasi donasi, pemantauan log & bukti foto, koreksi selisih stok fisik, pelepasan barang karantina, serta dukungan multi-lokasi).
3. **Tahap 3 / Integrasi Hardware (roadmap):** Integrasi loker fisik pintar (IoT) sehingga langkah "Ambil Barang" dan "Taruh Barang" membuka/mengunci slot loker secara otomatis.

---

## 2. Goals, Non-Goals, dan Anti-Goals

### Goals (Target Keberhasilan Tahap 1)
- Mahasiswa dapat mengecek ketersediaan barang secara real-time langsung dari HP sebelum datang ke rak.
- Proses meminjam satu atau beberapa barang sekaligus selesai cepat, ramah jempol di layar HP/tablet, dan tetap rapi di desktop.
- Setiap peminjaman terikat pada identitas mahasiswa UMS yang valid (`nim@student.ums.ac.id`) sehingga NIM tercatat otomatis dan email pengingat pasti terkirim ke alamat aktif.
- Alur pengembalian mudah dilakukan tanpa perlu menghafal kode transaksi, termasuk pengembalian sebagian lintas jenis barang, karantina otomatis jika barang berkendala, dan pembatalan cepat jika terjadi salah klik atau barang tidak ditemukan.
- Sistem menjaga keadilan rak *self-service* dengan batas pinjaman aktif (maksimal 3 unit) dan pemblokiran otomatis bagi peminjam yang masih terlambat (*overdue*).
- Sistem mengirim pengingat email otomatis sebelum hari-H (H-1), pada hari-H jatuh tempo, dan pengingat susulan jika melewati batas waktu.
- Mahasiswa dapat mendonasikan barang langsung lewat aplikasi sehingga katalog terus bertumbuh.
- Fondasi data dan arsitektur siap berkembang ke mode **Hybrid (admin)** dan **Tahap 3 (hardware loker)** tanpa merombak ulang aplikasi dari nol.

### Non-Goals (Sengaja Tidak Dibangun di Tahap 1)
- Integrasi hardware loker fisik / IoT / QR pembuka loker (masuk Tahap 3).
- Panel admin penuh untuk moderasi donasi, manajemen peran pengurus, atau koreksi stok via UI (masuk rencana Hybrid / Tahap 2; di Tahap 1 koreksi darurat & pemulihan barang karantina dilakukan langsung lewat dashboard Supabase).
- Dukungan multi-lokasi rak / multi-kampus (Tahap 1 mulai dari 1 titik lokasi rak saja).
- Sistem denda uang, pembayaran, atau sanksi akademik otomatis.
- Fitur sosial seperti ulasan/rating peminjam, chat antar-mahasiswa, atau notifikasi WhatsApp/SMS otomatis.
- Registrasi manual dengan username & password konvensional.

### Anti-Goals (Yang Akan Membuat Produk Ini Gagal Meski Secara Teknis Berjalan)
- **Form yang merepotkan di HP:** Jika mahasiswa harus mengisi ulang biodata panjang setiap kali meminjam atau kesulitan memilih barang di layar kecil, mereka akan enggan mencatat peminjaman di sistem *self-service*.
- **Stok tidak sinkron (*race condition*):** Dua mahasiswa menekan konfirmasi untuk unit terakhir barang yang sama dan keduanya berhasil meminjam, atau barang rusak langsung masuk stok tersedia lagi.
- **Email pengingat gagal terkirim / masuk Spam:** Menghilangkan alasan utama pengumpulan email kampus.
- **Tampilan desktop-first yang sempit atau pecah di HP:** Karena akses utamanya dari HP masing-masing mahasiswa.

---

## 3. Batasan & Konteks (Constraints)

- **Identitas & Domain Email:** Hanya mahasiswa dengan akun email UMS berdomain `@student.ums.ac.id` yang dapat melakukan transaksi (pinjam, donasi, kembalikan). Hasil verifikasi DNS (`MX` `aspmx.l.google.com` & `SPF` `_spf.google.com`) menunjukkan `@student.ums.ac.id` berjalan di **Google Workspace (Gmail)**.
- **Hosting & Domain Tahap 1:** Menggunakan domain gratis **`*.vercel.app`** (belum menggunakan domain kustom). Catatan migrasi: saat suatu hari berpindah ke domain kustom (mis. `pinjam.in`), mahasiswa perlu memasang ulang ikon PWA karena perubahan *origin* browser.
- **Perangkat & Platform:** Web App PWA, **mobile/tablet-first**, tetap responsif dan nyaman di desktop.
- **Operasional Tahap 1:** Murni *self-service* (tanpa penjaga di rak) pada 1 titik lokasi rak di kampus, dengan dukungan **1 alamat email PIC/pengurus** untuk menerima alert barang rusak & tautan kontak bantuan (WA/Email).
- **Anggaran:** Menggunakan layanan *free tier* (Vercel, Supabase, Google OAuth, Brevo) yang cukup untuk skala kampus.
- **Bahasa Antarmuka & Email:** Bahasa Indonesia *(keputusan default kami)*.
- **Zona Waktu:** WIB (`Asia/Jakarta`) untuk seluruh perhitungan tanggal jatuh tempo, jendela batal 15 menit, dan jadwal pengiriman email pengingat *(keputusan default kami)*.

---

## 4. Pendekatan yang Dipertimbangkan (Approaches)

### Opsi yang Digugurkan: File JSON Statis Saja
Awalnya sempat dipertimbangkan memakai data JSON saja di awal. Opsi ini digugurkan karena mahasiswa mengakses aplikasi dari **HP masing-masing** secara bersamaan, membutuhkan autentikasi `@student.ums.ac.id`, penyimpanan foto barang, sinkronisasi stok real-time, dan penjadwalan pengingat email—semuanya tidak dapat ditangani oleh JSON statis.

### Pendekatan 1: Langsung Full-Stack — Next.js + Tailwind + Supabase + Email Scheduler *(Dipilih)*
- **Frontend & PWA:** Next.js (App Router, TypeScript), Tailwind CSS, `shadcn/ui` + `lucide-react`, `zod`, Web App Manifest + Service Worker ringan (PWA *installable*).
- **Backend & Penyimpanan:** Supabase (Postgres + Row Level Security + RPC transaksional, Supabase Auth, Supabase Storage untuk foto barang & bukti pengembalian).
- **Email & Penjadwalan:** **Brevo** (free tier 300 email/hari, dipakai sekaligus sebagai Custom SMTP untuk Supabase Auth Email OTP dan layanan kirim email transaksional/pengingat tanpa wajib membeli domain kustom terlebih dahulu, dibungkus adapter tipis agar mudah beralih ke Resend bila nanti memiliki domain sendiri) + Cron Job harian (Vercel Cron / Supabase `pg_cron`).
- **Hosting:** Vercel (`*.vercel.app`).
- **Alasan Dipilih:** Langsung menghasilkan aplikasi yang bisa dipakai nyata oleh mahasiswa UMS di Tahap 1 tanpa kerja dua kali, seluruh komponen memiliki *free tier*, serta arsitektur Supabase (REST API + Realtime + Postgres) siap untuk ekspansi mode Hybrid (panel admin) dan Tahap 3 (hardware loker).
- **Trade-off:** Membutuhkan setup awal akun gratis (Supabase, Google Cloud OAuth, Brevo, Vercel) sekitar 15–20 menit sebelum pengembangan penuh, serta perlu verifikasi alamat pengirim di Brevo agar deliverability ke `@student.ums.ac.id` tetap baik.

### Pendekatan 2: UI-First Prototype (Next.js + Tailwind + Mock JSON) → Migrasi ke Supabase
- Membangun seluruh tampilan dan alur dengan data dummy JSON + `localStorage` dulu, lalu mengganti lapisan data ke Supabase setelah uji coba tampilan bersama tim.
- **Alasan Tidak Dipilih:** Menimbulkan pekerjaan migrasi tambahan, dan selama fase mock aplikasi belum bisa dipakai bersama antar-HP maupun mengirim email pengingat.

---

## 5. Rancangan Produk & Alur Pengguna

### 5.1 Autentikasi & Akses (Login Ringan `@student.ums.ac.id`)
- **Browse Katalog Bebas:** Siapa saja yang membuka `pinjam.in` langsung melihat halaman utama berisi katalog barang yang tersedia tanpa dipaksa login di awal.
- **Login Saat Beraksi:** Saat pengguna menekan **Lanjut Pinjam**, **Donasi**, atau **Kembalikan**, jika belum masuk, pengguna diarahkan ke layar masuk ringan (pilihan keranjang di katalog tetap disimpan di `localStorage` agar tidak hilang selama proses login).
- **Dua Metode Login Ringan Disiapkan di Tahap 1:**
  1. **Masuk dengan Google** (*Google Sign-In* via Supabase Auth) dengan parameter `hd=student.ums.ac.id` sebagai petunjuk pemilihan akun kampus.
  2. **Masuk dengan Kode OTP Email (6 digit)** via Supabase Auth yang dihubungkan ke **Brevo Custom SMTP** (menghindari limit bawaan Supabase 2 email/jam). Metode ini menjamin mahasiswa tetap bisa masuk walau kebijakan admin Google Workspace UMS membatasi aplikasi OAuth baru yang belum diverifikasi Google.
- **Penyatuan Akun & Validasi Domain Ketat (Server-Side):**
  - Karena parameter `hd` hanya petunjuk UI, sistem wajib memvalidasi akhiran `@student.ums.ac.id` di sisi server/database (Auth callback / trigger database + RLS). Akun selain `@student.ums.ac.id` ditolak dengan pesan jelas berbahasa Indonesia.
  - Supabase Auth menyatukan identitas berdasarkan email terverifikasi yang sama sehingga pengguna yang pernah masuk lewat Google lalu mencoba Email OTP (atau sebaliknya) tidak menghasilkan dua profil duplikat.
- **Ekstraksi NIM & Nama Otomatis:**
  - Prefix email sebelum `@` (contoh `l200250268` dari `l200250268@student.ums.ac.id`) otomatis disimpan sebagai `nim` pengguna (ditampilkan uppercase `L200250268` di UI).
  - Untuk Google Sign-In, `full_name` otomatis diambil dari profil Google. Untuk login pertama kali via Email OTP (tidak ada profil Google), pengguna diminta mengisi `full_name` singkat satu kali pada saat transaksi pertama atau onboarding mini, lalu disimpan ke tabel `profiles`.

### 5.2 Struktur Navigasi (Mobile/Tablet-First)
- **Bottom Navigation Bar** (di HP/tablet; berubah menjadi top navigation rapi di desktop):
  1. **Katalog** *(utama — halaman depan)*
  2. **Kembalikan** *(menampilkan badge jumlah pinjaman aktif user bila sudah login)*
  3. **Donasi**
- **Floating Cart Bar (di halaman Katalog):** Muncul di atas bottom nav ketika user memilih 1 atau lebih barang (contoh: *"2 unit dipilih · Lanjut Pinjam →"*).
- **Tautan Bantuan / Kontak PIC:** Tersedia ringkas di header/bantuan, layar sukses pinjam/donasi, dan tab Kembalikan (mengarah ke WA/Email PIC kampus dari env var).

### 5.3 Alur 1: Peminjaman Barang (Browse-First → Multi-Item → Form → Preview → Ambil)
1. **Katalog Barang (Halaman Utama):**
   - Menampilkan grid/list barang tersedia lengkap dengan foto, nama, kategori, dan sisa stok (`Tersedia N`). Barang dengan stok `0` tetap ditampilkan dengan status `Sedang dipinjam` (tombol nonaktif) agar mahasiswa mengetahui barang tersebut ada di sistem *(keputusan default kami)*.
   - Dilengkapi pencarian (*search*) dan filter kategori.
   - User dapat memilih **1 atau beberapa macam barang sekaligus** beserta jumlah unitnya.
2. **Aturan Batas & Blokir Peminjaman (ditegakkan di UI & server):**
   - **Batas maksimal 3 unit aktif per mahasiswa:** Total jumlah unit yang sedang dipinjam aktif ditambah unit pada keranjang saat ini tidak boleh melebihi **3 unit**.
   - **Blokir peminjam terlambat (*overdue*):** Jika akun memiliki minimal 1 barang yang melewati tanggal jatuh tempo (`due_date < hari ini` WIB) dan belum dikembalikan, checkout diblokir dengan banner peringatan jelas + tombol langsung menuju tab **Kembalikan**.
3. **Form Peminjaman:**
   - Memastikan user sudah login `@student.ums.ac.id`.
   - Menampilkan ringkasan barang yang dipilih (masih bisa ubah jumlah dalam batas kuota 3 unit atau hapus barang).
   - Identitas peminjam (**Email** & **NIM**) otomatis terisi dan terkunci dari akun login; **Nama** otomatis terisi dari profil (wajib diisi jika baru login lewat OTP pertama kali).
   - **Tanggal Pengembalian:** User memilih sendiri tanggal kembali dengan batas **maksimal 3 hari** sejak tanggal pinjam (hari ini s.d. H+3 WIB).
   - Catatan keperluan *(opsional)*.
4. **Preview Hasil Form ("Apakah kamu yakin?"):**
   - Menampilkan ringkasan lengkap: daftar barang + jumlah, nama, NIM, email, batas waktu kembali, dan lokasi pengambilan.
   - Dua aksi: **Edit Form** (kembali ke form tanpa kehilangan isian) atau **Konfirmasi Pinjam**.
5. **Selesai — "Silakan Ambil Barang":**
   - Transaksi diproses atomik melalui Postgres RPC `create_loan` (mengunci stok, mengecek blokir overdue, mengecek kuota maks 3 unit aktif, mengecek ketersediaan stok, lalu mengurangi `quantity_available`).
   - Layar sukses menampilkan instruksi **"Silakan ambil barang di [Lokasi Rak]"**, kode referensi transaksi (mis. `PJM-4821`), tanggal jatuh tempo, dan tombol **"Batalkan Peminjaman"** (aktif selama 15 menit pertama jika salah klik atau barang ternyata tidak ditemukan di rak) serta tautan kontak PIC.
   - Sistem mengirim **email konfirmasi peminjaman** ke `@student.ums.ac.id`.

### 5.4 Alur 2: Pengembalian & Pembatalan Mandiri
1. **Daftar Pinjaman Aktif (Tab Kembalikan):**
   - Menampilkan seluruh pinjaman aktif akun yang sedang login beserta status waktu (*Aktif*, *Jatuh Tempo Hari Ini*, atau *Terlambat X Hari*).
   - Untuk pinjaman yang usianya **≤ 15 menit sejak `borrowed_at`** dan belum ada barang yang dikembalikan, tampil tombol **"Batalkan Peminjaman"** (dengan konfirmasi singkat). Pembatalan memanggil RPC `cancel_loan` yang memvalidasi batas 15 menit di server, mengembalikan seluruh unit ke `quantity_available`, dan mengubah status pinjaman menjadi `cancelled`.
   - Untuk kendala setelah 15 menit (misal barang fisik tidak ditemukan di rak), tampil tautan jelas **Hubungi PIC**.
2. **Form Pengembalian (Per Jenis Barang / *Line-Item*):**
   - **Granularitas pengembalian sebagian *(keputusan default kami)*:** Pengembalian sebagian berlaku **antar jenis barang berbeda** dalam satu transaksi (misal pinjam 1 payung + 1 charger, bisa kembalikan payung hari ini dan charger besok). Jika meminjam lebih dari 1 unit dari barang yang *sama* pada satu baris transaksi, seluruh unit pada baris tersebut dikembalikan bersamaan.
   - User mencentang jenis barang yang dikembalikan → memilih kondisi barang:
     - **`Baik`**
     - **`Ada kendala / kerusakan`** *(wajib isi catatan singkat mengenai kendala)*
   - **Foto Bukti Taruh di Rak:** Pengambilan/upload foto dari kamera HP yang otomatis dikompresi di browser *(keputusan default kami: opsional namun sangat dianjurkan)*.
3. **Preview Hasil Form ("Apakah kamu yakin?"):**
   - Menampilkan daftar barang yang dikembalikan, kondisi, catatan kendala (bila ada), dan pratinjau foto.
   - Bisa **Edit** atau **Konfirmasi Pengembalian**.
4. **Selesai — "Terima Kasih / Barang Dikembalikan":**
   - Diproses atomik via Postgres RPC `return_loan_items`:
     - Jika kondisi **`Baik`**: `quantity_available` barang bertambah kembali sebesar jumlah unit yang dikembalikan.
     - Jika kondisi **`Ada kendala / kerusakan`**: unit **dikarantina otomatis** (`quantity_quarantined` bertambah, sedangkan `quantity_available` **tidak** bertambah) agar barang rusak tidak langsung terpinjam mahasiswa berikutnya. Sistem mengirim **email notifikasi kerusakan ke `PIC_EMAIL`** berisi detail barang, peminjam (Nama, NIM, Email), catatan kerusakan, dan tautan foto bukti.
   - Jika seluruh baris barang pada transaksi sudah berstatus `returned`, status `loans` berubah menjadi `completed`.
   - Sistem mengirim **email tanda terima pengembalian** ke mahasiswa.

### 5.5 Alur 3: Donasi Barang (Form → Preview → Taruh Barang)
1. **Form Donasi:**
   - Memastikan user sudah login `@student.ums.ac.id`.
   - Input:
     - **Foto barang** (wajib — ambil dari kamera HP atau galeri, otomatis dikompresi di browser).
     - **Nama barang** (wajib).
     - **Kategori** (Elektronik & Kabel, Alat Tulis & Kuliah, Perlengkapan Hujan/Harian, Lainnya *(keputusan default kami)*).
     - **Jumlah unit** (default `1`, minimal `1`).
     - **Kondisi barang** (`Baru`, `Baik / Layak Pakai`, `Cukup Baik`).
     - **Deskripsi singkat** (opsional, mis. *"Charger Type-C 33W, panjang kabel 1m"*).
   - Identitas donatur (Nama, NIM, Email) otomatis diambil dari akun login (jika login OTP pertama kali, wajib isi Nama).
2. **Preview Hasil Form ("Apakah kamu yakin?"):**
   - Pratinjau tampilan kartu barang + detail donasi.
   - Bisa **Edit Form** atau **Konfirmasi Donasi**.
3. **Selesai — "Silakan Taruh Barang":**
   - Di Tahap 1 (*self-service*), barang langsung masuk katalog dengan status `published` sehingga langsung bisa dilihat dan dipinjam mahasiswa lain.
   - Layar sukses menampilkan instruksi **"Silakan taruh barang di [Lokasi Rak]"** beserta tautan kontak PIC jika perlu bantuan koreksi.

### 5.6 Sistem Notifikasi Email Pengingat & Alert
Seluruh email menggunakan Bahasa Indonesia yang ramah dan ringkas, menyertakan daftar barang, tanggal jatuh tempo, lokasi rak, dan tautan langsung ke aplikasi.

| Jenis Email | Penerima | Kapan Dikirim | Aturan Anti-Spam / Idempotensi |
|---|---|---|---|
| **Konfirmasi Pinjam** | Peminjam | Segera setelah `create_loan` berhasil | 1x per transaksi |
| **Pengingat Sebelum Hari-H (H-1)** | Peminjam | 1 hari sebelum `due_date` (cron harian 08.00 WIB) | 1x per transaksi; hanya jika berdurasi ≥ 2 hari & masih ada barang belum kembali |
| **Pengingat Hari-H** | Peminjam | Tepat pada `due_date` (cron harian 08.00 WIB) | 1x per transaksi selama masih ada barang belum kembali |
| **Pengingat Terlambat (Overdue)** | Peminjam | Setiap hari setelah `due_date` terlewati (cron harian 08.00 WIB) | 1x per hari hingga seluruh barang kembali *(default kami: maks 7 kali pengingat harian)* |
| **Tanda Terima Pengembalian** | Peminjam | Segera setelah `return_loan_items` berhasil | 1x per aksi pengembalian |
| **Alert Barang Rusak / Berkendala** | `PIC_EMAIL` | Segera saat ada pengembalian berstatus `Ada kendala / kerusakan` | 1x per aksi pengembalian bermasalah |

Pengingat terjadwal dicatat di tabel `reminder_logs` dengan *unique constraint* `(loan_id, reminder_type, sent_for_date)` sehingga tidak mungkin terkirim ganda jika cron terpanggil lebih dari sekali.

---

## 6. Rancangan Data & Kesiapan Roadmap

### 6.1 Entitas Utama (Supabase Postgres)
1. **`profiles`**:
   - `id` (UUID, FK ke `auth.users`), `email` (unik, check constraint `@student.ums.ac.id`), `nim` (diturunkan otomatis dari prefix email), `full_name`, `role` (`student` | `admin`, default `student` — untuk mode Hybrid), `created_at`.
2. **`items`**:
   - `id`, `name`, `category`, `description`, `condition`, `photo_url`, `quantity_total`, `quantity_available`, `quantity_quarantined` (default `0`, mencatat unit rusak yang dikarantina), `donor_id` (FK ke `profiles`, nullable untuk barang awal kampus), `status` (`published` | `pending_review` | `archived`, default `published` di Tahap 1), `location_label` (default nama 1 lokasi rak Tahap 1), `locker_slot_code` (nullable — disiapkan untuk Tahap 3), `created_at`.
   - Constraint integritas: `quantity_available >= 0`, `quantity_quarantined >= 0`, `quantity_available + quantity_quarantined <= quantity_total`.
3. **`loans`**:
   - `id`, `borrower_id` (FK ke `profiles`), `loan_code` (kode pendek manusiawi mis. `PJM-4821`), `due_date` (`DATE` dalam zona WIB, maksimal `borrowed_at_wib_date + 3 days`), `notes`, `status` (`active` | `partially_returned` | `completed` | `cancelled`), `borrowed_at`, `completed_at`, `cancelled_at`.
4. **`loan_items`** *(1 baris per jenis barang dalam transaksi — skema flat)*:
   - `id`, `loan_id` (FK ke `loans`), `item_id` (FK ke `items`), `quantity` (jumlah unit dipinjam pada baris ini), `return_status` (`borrowed` | `returned`), `return_condition` (`good` | `damaged`, nullable), `return_notes` (nullable, wajib jika `damaged`), `return_photo_url` (nullable), `returned_at` (nullable).
5. **`reminder_logs`**:
   - `id`, `loan_id` (FK ke `loans`), `reminder_type` (`h_minus_1` | `due_today` | `overdue`), `sent_for_date` (`DATE` WIB), `sent_at`, `provider_message_id`.
   - Unique constraint: `(loan_id, reminder_type, sent_for_date)`.

### 6.2 Konsistensi Stok, Aturan Bisnis & Keamanan
- **Tiga Postgres RPC Transaksional (Atomik):**
  1. `create_loan(p_items, p_due_date, p_notes, p_full_name)`:
     - Memverifikasi user terautentikasi dengan email `@student.ums.ac.id`.
     - Mengunci profil peminjam (`SELECT ... FOR UPDATE` pada `profiles`) untuk mencegah bypass kuota secara paralel.
     - Memeriksa apakah peminjam memiliki pinjaman **overdue** → jika ya, tolak dengan kode error terstruktur.
     - Menghitung total unit yang sedang dipinjam aktif + total unit yang diminta → jika > **3 unit**, tolak dengan kode error terstruktur.
     - Memvalidasi `p_due_date` antara hari ini s.d. H+3 (WIB).
     - Mengunci baris `items` terkait (`ORDER BY id FOR UPDATE` agar bebas *deadlock*), memastikan `status = 'published'` dan `quantity_available >= requested_qty`, lalu mengurangi `quantity_available` dan menyimpan `loans` + `loan_items`.
  2. `cancel_loan(p_loan_id)`:
     - Memverifikasi pemilik pinjaman (`borrower_id = auth.uid()`), status masih `active`, belum ada `loan_items` yang `returned`, dan `now() - borrowed_at <= interval '15 minutes'`.
     - Mengembalikan seluruh unit ke `quantity_available` dan menandai `loans.status = 'cancelled'`, `cancelled_at = now()`.
  3. `return_loan_items(p_loan_id, p_returns)`:
     - Memverifikasi pemilik pinjaman dan baris `loan_items` masih `borrowed`.
     - Untuk setiap baris: jika `good` → tambah `quantity_available`; jika `damaged` → tambah `quantity_quarantined` (wajib ada `return_notes`).
     - Memperbarui status `loans` menjadi `completed` (bila seluruh baris sudah `returned`) atau `partially_returned`.
- **Row Level Security (RLS):**
  - `items`: publik boleh `SELECT` barang `status = 'published'`; user terautentikasi `@student.ums.ac.id` boleh `INSERT` donasi baru; perubahan stok hanya lewat RPC terkontrol (`SECURITY DEFINER` dengan pemeriksaan `auth.uid()` ketat).
  - `loans` & `loan_items`: user hanya bisa membaca transaksi miliknya (`borrower_id = auth.uid()`); mutasi status hanya lewat RPC di atas.
  - Supabase Storage bucket `item-photos`: publik bisa baca gambar katalog; upload hanya oleh user terautentikasi `@student.ums.ac.id` dengan batas ukuran file (mis. maks 1MB setelah kompresi client) dan tipe MIME gambar (`image/jpeg`, `image/png`, `image/webp`).

### 6.3 Rencana Lanjutan (Dicatat, Belum Dibangun di Tahap 1)
- **Mode Hybrid (Tahap 2):**
  - Mengaktifkan peran `admin` pada `profiles` dan membangun halaman `/admin` khusus pengurus.
  - Fitur moderasi donasi baru (`pending_review` → `published`), tinjauan foto bukti pengembalian, pelepasan/penghapusan unit dari `quantity_quarantined`, pemantauan daftar peminjam terlambat, dan koreksi manual stok fisik rak.
  - Ekspansi ke multi-lokasi rak (tabel `locations`).
- **Integrasi Hardware Loker (Tahap 3):**
  - Mengisi `locker_slot_code` pada `items` dan menambahkan tabel log perintah loker (`locker_commands`).
  - Saat user menyelesaikan "Ambil Barang" / "Taruh Barang", backend mengirim perintah buka slot ke mikrokontroler/gateway loker (via Supabase Realtime / MQTT bridge / webhook) dan mencatat konfirmasi pintu tertutup kembali.

---

## 7. Keputusan yang Diserahkan ke Builder vs Daftar Default Kami

### Diserahkan ke Implementer (Builder)
- Struktur folder Next.js App Router, pembagian komponen UI, dan detail styling Tailwind/`shadcn/ui`.
- Implementasi kompresi gambar di browser HP (mis. Canvas API / `browser-image-compression`, target dimensi maks 1200px, < 300KB WebP/JPEG).
- Konfigurasi PWA (`app/manifest.ts` + Service Worker ringan untuk aset statis agar installable tanpa meng-cache data stok secara basi).
- Desain adapter email (`sendEmail`) yang membungkus Brevo API/SMTP agar mudah dialihkan ke Resend di masa depan.
- Strategi pengujian unit/integrasi untuk validasi `@student.ums.ac.id`, batas 3 hari, batas 3 unit aktif, blokir overdue, pembatalan 15 menit, karantina barang rusak, dan idempotensi cron pengingat.

### Daftar Keputusan Default Kami (Silakan Koreksi Jika Perlu Diubah)
1. **Pengembalian sebagian berlaku per jenis barang (*line-item*):** Jika meminjam 2 jenis barang berbeda bisa dikembalikan terpisah; jika meminjam >1 unit dari barang yang sama dalam satu transaksi, dikembalikan bersamaan.
2. **Bahasa UI & Email:** Bahasa Indonesia.
3. **Zona Waktu & Jadwal Cron:** WIB (`Asia/Jakarta`), cron pengingat berjalan 1x sehari pukul **08.00 WIB**.
4. **Batas Pengingat Overdue:** Dikirim 1x/hari maksimal **7 kali** berturut-turut agar tidak menjadi spam permanen.
5. **Penyedia Email Tahap 1:** **Brevo** (free tier 300 email/hari, dipakai untuk Custom SMTP Email OTP sekaligus email transaksional/pengingat tanpa wajib domain kustom).
6. **Kategori Default Katalog:** Elektronik & Kabel, Alat Tulis & Kuliah, Perlengkapan Hujan/Harian, Lainnya.
7. **Barang Stok 0 di Katalog:** Tetap tampil dengan status `Sedang dipinjam` (tombol nonaktif).
8. **Foto Bukti Pengembalian:** Opsional namun dianjurkan (berbeda dengan Donasi yang wajib foto).
