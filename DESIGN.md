# DESIGN.md: Sistem Desain UI/UX pinjam.in (v2)

**Produk:** pinjam.in (PWA Peminjaman & Donasi Barang Self-Service Kampus UMS)  
**Arah Visual:** *Trustworthy & Friendly* (Structured Campus Trust + Warm Student Community, Royal Blue UMS + Cool Slate + Editorial Ink Line-Art + Custom Duotone Icons)  
**Design Read:** Mobile-first PWA item-lending and donation app for UMS campus users, in a Trustworthy & Friendly (Royal Blue UMS + Editorial Ink + Custom Duotone Icons) style.  
**Dials:** `ENERGY 2 (Balanced)` / `RHYTHM 2 (Consistent with purposeful breaks)` / `MOTION 2 (Purposeful interactive feedback & layout transitions)`  
**Mode Tema:** Light-Mode Only (tanpa dark mode; menjaga kejernihan foto barang dan keterbacaan di ruang terang kampus).

---

## 1. Identitas & Kepribadian Visual

- **Karakter:** Tertib namun dekat dengan mahasiswa. Cukup terstruktur agar pengguna menghargai batas pengembalian 3 hari pada rak *self-service* tanpa penjaga, sekaligus cukup hangat untuk mendorong donasi barang.
- **Wordmark:** `pinjam.in` memakai `Bricolage Grotesque` (weight 800, tracking `-0.03em`) dengan `pinjam` berwarna Slate Ink (`#0F172A`) dan `.in` berwarna Royal Blue (`#1D4ED8`), dilengkapi *brand mark* loker kecil pada halaman Masuk.
- **Tone & Micro-Copy (Bahasa Indonesia):**
  - Jelas, ringkas, ramah, langsung ke inti, dan konsisten memakai kosakata yang sama sepanjang alur (`Lanjut Periksa` -> `Konfirmasi [Pinjam / Pengembalian / Donasi]`).
  - Selaras dengan autentikasi email terbuka (`open_email_auth`): menyebut **email aktif** (kode OTP untuk `@student.ums.ac.id` maupun email umum, plus Google untuk Gmail pribadi; NIM otomatis hanya untuk prefix `1 huruf + 9 angka` dan dilengkapi pasca-OTP untuk angkatan 26+).
  - Tanpa *em dash* (`—`), tanpa emoji dekoratif, tanpa pesan teknis internal (`NEXT_PUBLIC_*`, "mode pengembangan"), dan menghindari rantai pemisah middle-dot (`·`) yang berlebihan.

---

## 2. Palet Warna & Token CSS (Terverifikasi WCAG AA)

Dibatasi pada **1 warna utama (Royal Blue UMS)**, **1 aksen lembut (Sky/Ice Blue)**, **basis netral (Putih, Cool Slate, Warm Paper)**, dan **warna semantik khusus status nyata**.

```css
:root {
  /* Netral & Permukaan */
  --bg-canvas: #f8fafc;        /* Cool slate lembut sebagai latar kanvas */
  --surface: #ffffff;          /* Kartu, nav bar, dropdown, bottom sheet */
  --surface-subtle: #f1f5f9;   /* Search pill, baris pilihan idle, input read-only */
  --surface-warm: #fdfbf7;     /* Latar ilustrasi editorial, empty state, fallback foto */
  --border: #e2e8f0;           /* Hairline 1px pemisah struktur */
  --border-strong: #7c8ba1;    /* Border input, tombol outline, & kontrol idle (3.46:1 di atas putih, >= 3:1 WCAG 1.4.11) */

  /* Teks (Seluruh pasangan lulus WCAG AA >= 4.5:1) */
  --ink-primary: #0f172a;      /* >15:1 di atas putih */
  --ink-secondary: #475569;    /* 7.24:1 di atas #f8fafc */
  --ink-muted: #526074;        /* 5.84:1 di atas #f1f5f9, 6.39:1 di atas putih */

  /* Biru Utama (Selaras Identitas UMS) */
  --blue-primary: #1d4ed8;     /* CTA utama, tab aktif, Campus Pass (6.70:1 dgn putih) */
  --blue-primary-hover: #1e40af;
  --blue-soft: #eff6ff;        /* Pill tab aktif, tombol soft, chip terpilih */
  --blue-soft-border: #bfdbfe; /* Border lembut elemen aktif */
  --blue-on-dark-muted: #dbeafe; /* Teks sekunder di atas Campus Pass biru (5.49:1) */
  --sky-accent: #0284c7;       /* Aksen sekunder & spot color ilustrasi */

  /* Warna Semantik (Hanya untuk status nyata) */
  --status-ok-bg: #ecfdf5;
  --status-ok-text: #047857;   /* 5.21:1 di atas #ecfdf5 */
  --status-warn-bg: #fffbeb;
  --status-warn-text: #b45309; /* 4.84:1 di atas #fffbeb */
  --status-danger-bg: #fef2f2;
  --status-danger-text: #b91c1c; /* 5.91:1 di atas #fef2f2 */

  /* Spot Color Ilustrasi Editorial (hanya di dalam SVG ilustrasi & fallback) */
  --illust-amber: #f59e0b;
  --illust-sky: #38bdf8;
}
```

- **Aturan Aksen Tunggal (One Deliberate Accent):** Di halaman Katalog, tombol `+ Pinjam` saat idle memakai permukaan **netral** (`bg-surface border-border-strong text-ink-primary`). Royal Blue baru menyala sebagai sinyal fokus pada: barang terpilih (stepper `- 1 +` + border kartu), tab/kategori aktif, dan CTA utama (`Lanjut Pinjam`).

---

## 3. Tipografi (`next/font/google`)

- **Display & Heading:** `Bricolage Grotesque` (`600`, `700`, `800`) untuk wordmark `pinjam.in`, judul halaman/sheet, nama barang, kode transaksi (`PJM-4821`), dan judul layar sukses.
- **Body & UI:** `Plus Jakarta Sans` (`400`, `500`, `600`, `700`) untuk body, label form, input, tombol, badge, dan navigasi.
- **Angka & Kode (`tabular-nums`):** Wajib aktif pada jumlah stok, kuota (`2/3 unit`), NIM, kode transaksi, hitung mundur batal 15 menit, dan tanggal.

---

## 4. Sistem Custom Icons (Tanpa `lucide-react`)

Seluruh ~28 ikon aplikasi dibangun sebagai sistem ikon internal di `src/components/icons/` dengan spesifikasi seragam:
- **Kanvas & Garis:** `viewBox="0 0 24 24"`, `strokeWidth="1.9"`, `strokeLinecap="round"`, `strokeLinejoin="round"`, proporsi sudut membulat editorial.
- **State Idle vs Active (prop `active?: boolean`):**
  - **Idle:** Garis outline bersih (`currentColor`), isi transparan, ringan dipindai.
  - **Active:** Bentuk *duotone / solid filled* dengan *cutout* putih dan aksen `--blue-soft` / `--blue-primary`, disertai transisi CSS GPU-accelerated (`transform`, `opacity`, `fill`).
- **Ikon Domain Khusus:**
  - **4 Tab Navigasi:** Katalog (rak 4 kotak -> terisi solid biru), Kembalikan (kotak loker + panah -> pintu tertutup + centang solid), Donasi (kotak berbagi + plus -> terisi duotone), Akun (kartu profil -> solid duotone).
  - **5 Kategori Katalog:** Semua (rak penuh), Elektronik & Kabel (steker/USB-C), Alat Tulis & Kuliah (pensil + penggaris), Perlengkapan Harian (payung lipat), Lainnya (kotak utilitas).
  - **Ikon Interaktif:** Filter slider (knob bergeser saat panel terbuka), Keranjang (tas/kotak rak), Copy (berubah ke Check saat tersalin).

---

## 5. Layout, Blueprint & Variasi Ritme Antar Layar

### 5.1 Sticky Top Navigation (`62px`) & Filter/Sort Overlay
- **Mobile:** Logo `pinjam.in` (`p.`) di kiri + Search pill terintegrasi di tengah (pada `/`) + tombol ikon **Riwayat** (`/riwayat`) di kanan.
- **Desktop (`>= 1024px`):** Logo `pinjam.in` + 4 link navigasi dengan indikator aktif `layoutId` di kiri, Search pill (pada `/`) atau pintasan kontekstual (`+ Donasi Barang` / `Lihat Katalog`) + tombol ikon **Riwayat** di kanan.
- **Overlay Filter & Urutkan:** Panel meluncur di atas katalog tanpa *layout shift* dengan *focus trap* keyboard penuh untuk menyaring ketersediaan (`Semua` / `Tersedia saja`) dan urutan (`Terbaru`, `Stok terbanyak`, `Nama A-Z`).

### 5.2 Halaman Katalog (`/`)
```
+---------------------------------------------------+
| [pinjam.in]         [ (Q) Cari barang...   (===) ]|  <- Sticky TopNav (62px)
+---------------------------------------------------+
|  [Semua] [Elektronik] [Alat Tulis] [Harian] [Lain]|  <- 1-Tap Category Strip
|  =======                                          |     (grid-cols-5 mobile, flex desktop)
+---------------------------------------------------+
| Katalog Barang (6 siap dipinjam)     [Grid | List]|  <- Toolbar
+---------------------------------------------------+
| +-------------------+   +-------------------+     |
| | [Sisa 2]          |   | [Sisa 1]          |     |  <- Morphing Grid / List
| | (Foto / Category  |   | (Foto / Category  |     |     (List: single-row compact)
| |  Visual Fallback) |   |  Visual Fallback) |     |
| | Kabel USB-C 33W   |   | Payung Lipat      |     |
| | [   + Pinjam    ] |   | [ -   1   +  ]    |     |  <- Neutral idle, Blue active
| +-------------------+   +-------------------+     |
+---------------------------------------------------+
|   [ [Bag] 1/3 unit terpilih    | Lanjut Pinjam ]  |  <- Animated FloatingCartBar
+---------------------------------------------------+
|  ([#])      [<-]         [+]          [o]         |  <- BottomNav (Option 1A:
| Katalog   Kembalikan   Donasi        Akun         |     soft blue pill layoutId)
+---------------------------------------------------+
```

### 5.3 Bottom Navigation Bar (Opsi 1A, Mobile & Tablet `< 1024px`)
- 4 tab (`Katalog`, `Kembalikan` + badge aktif/merah overdue, `Donasi`, `Akun`), tinggi `68px` + `env(safe-area-inset-bottom)`.
- Tab aktif menampilkan **soft blue pill (`bg-blue-soft`)** di belakang ikon yang meluncur halus antar-tab via `motion` `layoutId`, dipadukan dengan ikon *solid/duotone* Royal Blue + label bold biru.

### 5.4 Swipeable Bottom Sheets (`ItemDetailSheet` & `BorrowCheckoutSheet`)
- Backdrop scrim seragam (`--backdrop-scrim`, `rgb(15 23 42 / 0.28)`), radius atas `24px`, dan *drag handle* yang **benar-benar mendukung swipe-to-dismiss** ke bawah pada layar sentuh/pointer.
- Di dalam `BorrowCheckoutSheet`, step `Form -> Periksa -> Selesai` dilengkapi **Progress Stepper 3 tahap** ringkas dan transisi horizontal lembut.

### 5.5 Halaman Kembalikan (`/kembalikan`) & Donasi (`/donasi`)
- Dilengkapi **Progress Stepper 3 tahap** di atas layar (`1. Isi Data`, `2. Periksa`, `3. Selesai`) agar posisi pengguna selalu jelas.
- Pilihan kondisi pengembalian (`Baik` vs `Ada kendala`) memakai gaya *selectable option cards* lembut (tint semantik + indikator terpilih).
- Layar Sukses (di Pinjam, Kembalikan, & Donasi) mengadopsi hierarki fokus tinggi (referensi #12): ilustrasi editorial organik di atas (bisa diketuk langsung untuk memutar ulang, tanpa tombol `"Putar ulang"`), blok **Kode Transaksi** besar yang bisa disalin **1-tap** dengan feedback centang + toast, lalu lokasi rak & tombol aksi bertumpuk rapi.

### 5.6 Halaman Akun (`/akun`), Riwayat (`/riwayat`), & Halaman Masuk Standalone (`/masuk`)
- **Halaman Masuk Standalone (`/masuk`, Option A v2):** Tampil penuh tanpa `TopNav` dan `BottomNav` (hanya tautan `Kembali ke katalog` dan wordmark `pinjam.in`). Panggung atas Royal Blue diisi wajah maskot mata **flat vector playful tanpa outline hitam** (`MascotEyes`) dengan tatapan interaktif mengikuti input, ditemani **speech bubble menghadap ke atas** (`MascotSpeechBubble`) sebagai saluran tunggal seluruh sapaan, status OTP, error, dan arahan lengkapi NIM. Di bawahnya terdapat white bottom sheet ringkas berisi form Email OTP (utama untuk `@student.ums.ac.id` & email umum) + Google (untuk Gmail pribadi), 6 kotak OTP terpisah (`OtpPinInput`), serta tahap **Lengkapi NIM** pasca-OTP khusus akun `@student.ums.ac.id` angkatan 26+.
- **Halaman Akun (`/akun`):** Untuk pengguna belum login (Opsi B), menampilkan kartu ajakan masuk ringkas (menuju `/masuk?next=%2Fakun`) + **Bantuan & Lokasi Rak**. Setelah login, berisi **Identity Pass Card** Royal Blue (`#1D4ED8`) dengan inisial, nama, email, NIM, tombol keluar, serta bar kuota aktif `X / 3 unit`; diikuti **Data Profil**, pintasan **Riwayat Pinjaman & Donasi**, dan **Bantuan & Lokasi Rak**.
- **Halaman Riwayat (`/riwayat`):** Diakses dari ikon Riwayat di header atau pintasan di `/akun`. Menampilkan tab filter `Semua` / `Pinjaman` / `Donasi` dengan daftar riwayat bergaya Revolut bersih per seksi. Rute `/kembalikan`, `/donasi`, dan `/riwayat` langsung mengarahkan tamu ke `/masuk?next=...` lalu kembali ke tujuan setelah selesai masuk.

---

## 6. Ilustrasi Editorial & Category Visual Fallback

Seluruh ilustrasi memakai gaya **Editorial Ink Line-Art** (`#0F172A` tinta `2.2px` dengan kurva organik, *spot color* offset `--blue-soft`, `--illust-sky`, `--illust-amber` di atas `--surface-warm`):
1. `BorrowSuccessIllustration`: loker membuka dengan perspektif engsel + objek kampus nyata (kabel/payung/buku) keluar + centang biru.
2. `ReturnSuccessIllustration`: objek kampus meluncur masuk slot loker + pintu menutup + centang hijau atau peringatan karantina amber.
3. `DonateSuccessIllustration`: kotak donasi mendarat di rak kampus + sinar apresiasi 1x + centang biru.
4. `EmptySearchIllustration`: rak kosong bertingkat + kaca pembesar menyapu 1x.
5. `EmptyCatalogIllustration` *(baru)*: rak kampus kosong yang ramah mengajak donasi pertama.
6. `EmptyLoansIllustration` *(baru)*: loker rapi terkunci tenang menandakan tidak ada tanggungan pinjaman.
7. `MascotEyes` *(Option A v2)*: maskot mata flat playful tanpa outline hitam (bola mata putih, iris sky-blue, pupil navy dengan kilau ganda, alis kapsul lembut, jambul kecil, dan paruh amber) dengan tatapan reaktif dan speech bubble terpadu di halaman `/masuk`.
8. `CategoryArtwork` *(baru)*: ilustrasi visual fallback per kategori (Elektronik & Kabel, Alat Tulis & Kuliah, Perlengkapan Harian, Lainnya) untuk kartu barang tanpa foto.

---

## 7. Sistem Motion & Feedback (`motion` LazyMotion + `sonner`)

- **Library:** `motion` (`LazyMotion` dengan `domMax` untuk shared-element `layoutId`, morphing Grid/List, dan drag-to-dismiss gesture) + CSS keyframes ringan untuk ilustrasi SVG.
- **Toast (`sonner`) Selektif:** Hanya untuk feedback aksi mikro yang bernilai: **Undo** saat menghapus item dari keranjang, **Kode transaksi tersalin**, **Pinjaman dibatalkan**, dan **Nama profil tersimpan**.
- **Aksesibilitas Gerak:** Bungkus root aplikasi dengan `<MotionConfig reducedMotion="user">` dan pertahankan `@media (prefers-reduced-motion: reduce)` pada seluruh animasi CSS.

---

## 8. Ringkasan Alasan Keputusan (R-31)

- **Kenapa 100% Custom Icons & hapus `lucide-react`:** Menghilangkan tampilan default template AI, menyatukan ketebalan garis dengan ilustrasi editorial, dan memberi pembeda *idle vs active* yang instan sambil memangkas dependency.
- **Kenapa tombol `+ Pinjam` netral saat idle:** Menjaga Royal Blue sebagai satu aksen fokus (hanya barang terpilih & CTA utama yang menyala biru).
- **Kenapa Category Strip 1-tap + Filter Overlay khusus status/urutan:** Mempercepat eksplorasi di HP dari 3 ketukan menjadi 1 ketukan sekaligus memamerkan ikon kategori custom.
- **Kenapa Campus Pass Royal Blue di `/akun` + list datar bergaya Revolut:** Menciptakan variasi ritme visual (`RHYTHM 2`) sehingga halaman Akun punya satu titik fokus jelas dan tidak tampak seperti tumpukan kartu seragam.
- **Kenapa `--ink-muted` diubah ke `#526074`:** Memastikan seluruh teks sekunder lulus WCAG AA >= 4.5:1 di atas semua permukaan (`5.84:1` pada `#f1f5f9`, `6.39:1` pada putih).
