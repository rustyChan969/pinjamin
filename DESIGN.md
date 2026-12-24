# DESIGN.md: Sistem Desain UI/UX pinjam.in

**Produk:** pinjam.in (PWA Peminjaman & Donasi Barang Mahasiswa UMS)  
**Arah Visual:** Opsi C — *Trustworthy & Friendly* (Gabungan *Structured Campus Trust* + *Warm Student Community*)  
**Design Read:** Mobile-first PWA item-lending and donation app for UMS students, in a Trustworthy & Friendly (Royal Blue UMS + Cool Slate + Editorial Ink Line-Art) style.  
**Dials:** `ENERGY 2 (Balanced)` / `RHYTHM 2 (Consistent with purposeful breaks)` / `MOTION 2 (Purposeful interactive feedback transitions)`

---

## 1. Identitas & Kepribadian Visual

- **Karakter:** Resmi namun dekat dengan mahasiswa. Cukup terstruktur agar mahasiswa menghargai batas waktu pengembalian 3 hari pada sistem *self-service* tanpa penjaga, sekaligus cukup hangat dan ringan agar mahasiswa nyaman berdonasi barang.
- **Wordmark:** `pinjam.in` menggunakan `Bricolage Grotesque` (weight 800, tracking `-0.03em`) dengan `pinjam` berwarna Slate Ink (`#0F172A`) dan `.in` berwarna Royal Blue (`#1D4ED8`). *(Belum menggunakan ikon logo grafis sampai disepakati bersama tim.)*
- **Tone & Micro-Copy (Bahasa Indonesia):**
  - Jelas, ringkas, ramah, dan langsung ke inti (tidak kaku seperti formulir birokrasi dan tidak berlebihan).
  - Hangat di Katalog, Donasi, dan layar terima kasih; tegas namun sopan pada batas waktu 3 hari, kuota 3 unit aktif, dan status *overdue*.
  - Tanpa *em dash* (`—`), tanpa emoji dekoratif di elemen UI/tombol/heading, dan tanpa jargon pemasaran kosong.

---

## 2. Palet Warna & Token CSS

Dibatasi pada **1 warna utama (Royal Blue UMS)**, **1 warna aksen lembut (Sky/Ice Blue)**, **basis netral (Putih & Cool Slate)**, dan **warna semantik khusus status nyata** (seluruh teks memenuhi kontras WCAG AA minimal `4.5:1`).

```css
:root {
  /* Netral & Permukaan */
  --bg-canvas: #f8fafc;        /* Cool slate lembut sebagai latar halaman */
  --surface: #ffffff;          /* Kartu, nav bar, dropdown, bottom sheet */
  --surface-subtle: #f1f5f9;   /* Search pill, input read-only, hover halus */
  --surface-warm: #fdfbf7;     /* Latar kotak ilustrasi editorial & empty state */
  --border: #e2e8f0;           /* Hairline 1px pemisah struktur */
  --border-strong: #cbd5e1;    /* Border input & tombol outline */

  /* Teks */
  --ink-primary: #0f172a;      /* Teks utama (>15:1 di atas putih) */
  --ink-secondary: #475569;    /* Teks sekunder (>7:1 di atas putih) */
  --ink-muted: #64748b;        /* Metadata ringan (>=4.6:1 di atas putih) */

  /* Biru Utama (Selaras Identitas UMS) */
  --blue-primary: #1d4ed8;     /* CTA utama, tab aktif, border terpilih (>6.7:1 dengan teks putih) */
  --blue-primary-hover: #1e40af;
  --blue-soft: #eff6ff;        /* Tint aksen tombol soft, chip aktif, slot ilustrasi */
  --blue-soft-border: #bfdbfe; /* Border halus elemen bertema biru */
  --sky-accent: #0284c7;       /* Aksen sekunder & spot color ilustrasi */

  /* Warna Semantik (Hanya untuk status nyata) */
  --status-ok-bg: #ecfdf5;
  --status-ok-text: #047857;   /* Stok tersedia & pengembalian selesai */
  --status-warn-bg: #fffbeb;
  --status-warn-text: #b45309; /* Jatuh tempo hari ini & karantina rusak */
  --status-danger-bg: #fef2f2;
  --status-danger-text: #b91c1c; /* Terlambat (overdue) & blokir peminjaman */

  /* Spot Color Ilustrasi Editorial (hanya di dalam SVG ilustrasi) */
  --illust-amber: #f59e0b;
  --illust-sky: #38bdf8;
}
```

- **Mode Tema:** Light-mode sebagai tema utama (paling nyaman dipakai mahasiswa di ruangan terang/kampus dan menjaga kejelasan foto barang).

---

## 3. Tipografi (`next/font/google`)

Menggunakan **Opsi 2**:
- **Display & Heading:** **`Bricolage Grotesque`** (`600`, `700`, `800`) untuk wordmark `pinjam.in`, judul halaman/sheet, nama barang pada kartu katalog, dan judul layar sukses. Memberi karakter organik yang menyatu dengan ilustrasi *editorial ink line-art*.
- **Body & UI:** **`Plus Jakarta Sans`** (`400`, `500`, `600`, `700`) untuk paragraf, label form, input, tombol, badge, dan navigasi. Keterbacaan sangat tinggi di layar HP ukuran kecil.
- **Angka & Kode (`font-variant-numeric: tabular-nums`):** Wajib aktif pada jumlah stok, kuota (`2/3 unit`), NIM (`L200250268`), kode transaksi (`PJM-4821`), dan tanggal jatuh tempo agar selalu sejajar rapi.

---

## 4. Bentuk, Elevasi & Responsivitas

- **Hierarki Border Radius (tidak semua pill):**
  - Kartu barang, kartu form, kotak ilustrasi: `16px` (`rounded-2xl`)
  - Bottom sheet & overlay filter dropdown (sudut bawah): `22px`
  - Input form, tombol utama/sekunder, stepper: `10px–12px` (`rounded-xl`)
  - Search bar atas & chip filter kategori: `9999px` (`rounded-full`)
- **Elevasi & Bayangan (Restrained):**
  - Kartu katalog & panel form duduk datar dengan border `1px` (`--border`) tanpa shadow berat.
  - Shadow (`0 18px 36px -10px rgba(15,23,42,0.18)`) hanya dipakai pada lapisan mengambang: **Overlay Filter Dropdown**, **Floating Cart Bar**, dan **Bottom Sheet**.
- **Target Sentuh & Breakpoint:**
  - Seluruh elemen interaktif memenuhi ukuran tap target minimal **`44×44px`** (nav bawah `66px` + `env(safe-area-inset-bottom)`).
  - **Mobile (`< 640px`):** Grid katalog 2 kolom (atau List 1 kolom via toggle), Bottom Nav 4 tab.
  - **Tablet (`640px–1023px`):** Grid katalog 3 kolom, lebar konten terpusat rapi.
  - **Desktop (`>= 1024px`):** Grid katalog 4 kolom, navigasi dapat beradaptasi rapi ke top navigation atau rail terpusat dengan lebar maksimal nyaman dibaca (`max-w-5xl`).

---

## 5. Struktur Navigasi & Layout Layar Utama

### 5.1 Sticky Top Navigation (Tinggi Tetap `62px`)
- Sisi kiri: Wordmark `pinjam.in`.
- Sisi kanan (mengisi sisa lebar di halaman Katalog): **Search Bar terintegrasi** dengan **ikon Filter di dalam sisi kanan search bar** (menampilkan titik biru aktif ketika ada filter terpasang).
- **Overlay Filter Dropdown (Anti-Geser):**
  - Diposisikan absolut (`position: absolute; top: 100%; left: 0; right: 0;`) di atas konten katalog bersama *backdrop* redup tipis (`rgba(15,23,42,0.28)`).
  - **Katalog di belakangnya tidak boleh ikut bergeser/turun** saat filter dibuka.
  - Kemunculan menggunakan transisi `transform` + `opacity` + `clip-path` dengan kurva `cubic-bezier(0.22, 1, 0.36, 1)` (`380ms`), bisa ditutup lewat tombol tutup, klik backdrop, atau tombol `Escape`.

### 5.2 Toolbar & Kartu Katalog
- Baris ringkas di atas daftar barang: judul/jumlah barang tersedia (kiri) + **Toggle tampilan Grid / List** 1-tap (kanan).
- **Mode Grid (default):** 2 kolom di HP (3 di tablet, 4 di desktop). Foto rasio `4:3`, tag stok di pojok kiri atas (`Sisa N` hijau / `Sedang dipinjam` abu), nama barang, kategori, dan tombol `+ Pinjam` yang berubah menjadi stepper `− 1 +` dengan border Royal Blue saat terpilih.
- **Mode List:** 1 kolom horizontal di HP dengan thumbnail `74×74px`, info teks lebih lega, dan kontrol `+ Pinjam` / stepper di sisi kanan.
- Tap area foto/info kartu membuka **Bottom Sheet Detail Barang** (foto besar, deskripsi, kondisi, lokasi rak, tombol tambah ke daftar pinjam).

### 5.3 Floating Cart Bar
- Muncul halus dari bawah (di atas Bottom Nav) hanya ketika ≥1 barang dipilih di Katalog.
- Menampilkan progres kuota (`2/3 unit · 2 jenis barang`) dan tombol CTA **Lanjut Pinjam**.

### 5.4 Bottom Navigation Bar (4 Tab)
1. **Katalog** (utama)
2. **Kembalikan** (dengan badge angka pinjaman aktif; berubah ke warna merah jika ada pinjaman *overdue*)
3. **Donasi**
4. **Akun** (identitas `@student.ums.ac.id` + NIM otomatis, tampilan login Google + Email OTP saat belum masuk, kuota aktif, dan kartu **Bantuan / Hubungi PIC**)

Penanda tab aktif selalu menggabungkan **indikator garis atas biru + ketebalan font + warna ikon/teks** (tidak mengandalkan warna saja).

---

## 6. Ilustrasi Editorial & Sistem Animasi Feedback

Gaya ilustrasi mengadopsi **hand-drawn ink line-art + spot color minimal** (terinspirasi referensi Library of Things #5) dengan garis tinta `#0F172A` (`stroke-width: 2–2.5px`) dan aksen warna biru UMS (`#1D4ED8`), sky blue (`#38BDF8`), serta ochre hangat (`#F59E0B`) di atas latar `#FDFBF7`.

Seluruh animasi bersifat **one-shot feedback yang dipicu interaksi pengguna** (bukan animasi loop permanen), menggunakan CSS/SVG ringan (`cubic-bezier(0.22, 1, 0.36, 1)` & spring `cubic-bezier(0.34, 1.56, 0.64, 1)`), dan **wajib dinonaktifkan/disederhanakan pada `@media (prefers-reduced-motion: reduce)`**:

| Momen Interaksi | Feedback Visual & Animasi | Tujuan Psikologis / UX |
|---|---|---|
| **Filter Dropdown** | Slide-down overlay halus (`cubic-bezier(0.22, 1, 0.36, 1)`) + ikon filter berputar 90° | Membuka kontrol filter tanpa mengganggu posisi baca katalog |
| **Tambah Barang (`+ Pinjam`)** | Kartu *pop* singkat → tombol berubah ke stepper → *Floating Cart Bar* memantul ringan (`bump`) | Memberi sinyal taktil barang masuk daftar pinjam |
| **Mentok Kuota 3/3 Unit** | *Floating Cart Bar* bergetar horizontal singkat (*micro-shake*) + pesan batas kuota | Memberi tahu batas kuota secara instan & intuitif |
| **Berhasil Pinjam** | Pintu slot loker terbuka → barang muncul dengan *spring* → centang biru tergambar (`stroke-dashoffset`) | Memberi kepastian visual bahwa barang siap diambil di rak |
| **Berhasil Kembalikan (Baik)** | Barang masuk ke slot → pintu loker menutup → centang hijau tergambar | Memberi rasa lega (*closure*) tanggungan pinjaman selesai |
| **Kembalikan (Ada Kendala)** | Barang masuk slot kuning lembut → pintu menutup → ikon peringatan amber tergambar | Menegaskan unit dikarantina & laporan diteruskan ke PIC |
| **Berhasil Donasi** | Kotak donasi mendarat lembut di rak → garis sinar apresiasi memekar 1x → centang biru tergambar | Memberi apresiasi emosional ringan kepada donatur |
| **Pencarian Kosong** | Kaca pembesar pada ilustrasi menyapu 1x singkat + tombol *Reset filter* | Memperjelas penyebab kosong dan aksi pemulihan langsung |

---

## 7. Ringkasan Alasan Keputusan (Design Rationale)

- **Kenapa Royal Blue `#1D4ED8` + Cool Slate:** Selaras dengan warna resmi UMS (Biru Tua), kontras tinggi (>6.7:1), dan membangun rasa disiplin terhadap batas pengembalian 3 hari tanpa terlihat kaku.
- **Kenapa `Bricolage Grotesque` + `Plus Jakarta Sans`:** Menggabungkan kepribadian hangat yang cocok dengan ilustrasi *line-art* (di heading) dengan keterbacaan presisi tinggi (di form, stok, dan tanggal pada layar HP).
- **Kenapa Filter Overlay di dalam Search Bar:** Menjaga Top Nav tetap bersih satu baris di layar HP, sekaligus menghilangkan *layout shift* saat mahasiswa menyaring kategori.
- **Kenapa 4 Tab Bottom Nav (`Akun` di bawah):** Menjaga jangkauan jempol di HP untuk seluruh fungsi utama sekaligus memusatkan profil `@student.ums.ac.id`, login, dan kontak PIC di satu tempat tanpa memenuhi header atas.
- **Kenapa Toggle Grid & List:** Mendukung dua pola pemakaian mahasiswa: *browse* visual (Grid 2 kolom) dan pencarian cepat daftar inventaris (List).
