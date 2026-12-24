-- OPTIONAL MANUAL DEV SEED FOR pinjam.in (Phase 1)
-- WARNING: Sample starter items for local or staging development testing only.
-- Never run automatically in production without reviewing stock counts and locations.
-- Never imported by src/ runtime code. Safe to re-run (ON CONFLICT DO NOTHING).

INSERT INTO public.items (
  id,
  name,
  category,
  description,
  condition,
  photo_url,
  quantity_total,
  quantity_available,
  quantity_quarantined,
  donor_id,
  status,
  location_label
)
VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    'Kabel Charger USB-C 33W',
    'Elektronik & Kabel',
    'Kabel pengisi daya cepat USB-C panjang 1 meter untuk HP atau tablet kuliah.',
    'Baik / Layak Pakai',
    NULL,
    2,
    2,
    0,
    NULL,
    'published',
    'Rak Utama'
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    'Adapter HDMI ke Type-C',
    'Elektronik & Kabel',
    'Konverter presentasi laptop atau tablet ke proyektor ruang kelas.',
    'Baik / Layak Pakai',
    NULL,
    1,
    1,
    0,
    NULL,
    'published',
    'Rak Utama'
  ),
  (
    '00000000-0000-4000-8000-000000000003',
    'Kalkulator Ilmiah',
    'Alat Tulis & Kuliah',
    'Kalkulator fungsi ilmiah standar untuk praktikum dan kuis.',
    'Cukup Baik',
    NULL,
    2,
    2,
    0,
    NULL,
    'published',
    'Rak Utama'
  ),
  (
    '00000000-0000-4000-8000-000000000004',
    'Set Spidol Whiteboard & Penghapus',
    'Alat Tulis & Kuliah',
    'Spidol hitam dan biru lengkap dengan penghapus papan tulis.',
    'Baru',
    NULL,
    2,
    2,
    0,
    NULL,
    'published',
    'Rak Utama'
  ),
  (
    '00000000-0000-4000-8000-000000000005',
    'Payung Lipat Ringkas',
    'Perlengkapan Harian',
    'Payung lipat tahan angin untuk mobilitas antar gedung saat hujan.',
    'Baik / Layak Pakai',
    NULL,
    3,
    3,
    0,
    NULL,
    'published',
    'Rak Utama'
  ),
  (
    '00000000-0000-4000-8000-000000000006',
    'Stop Kontak Roll Mini 3 Lubang',
    'Lainnya',
    'Kabel ekstensi ringkas untuk kegiatan diskusi kelompok atau rapat.',
    'Cukup Baik',
    NULL,
    1,
    1,
    0,
    NULL,
    'published',
    'Rak Utama'
  )
ON CONFLICT (id) DO NOTHING;
