# LOKTA — Roadmap Rencana Implementasi

**Spec:** [`prd.md`](../../../prd.md)

PRD mencakup beberapa subsistem yang bisa diuji sendiri-sendiri, jadi implementasinya dipecah menjadi 8 plan (Plan 3 dipecah menjadi 3a backend+simulator dan 3b app mobile; Plan 4 menjadi 4a kurir dan 4b admin; Plan 5 menjadi 5a tracking + e-commerce dan 5b sensor, analitik & demo). Setiap plan menghasilkan software yang berjalan dan teruji. Plan berikutnya ditulis detail setelah plan sebelumnya selesai, agar memakai nama dan tipe yang benar-benar sudah ada.

| # | Plan | Hasil yang bisa didemokan | Bergantung pada | PRD | Estimasi |
|---|---|---|---|---|---|
| 1 | [Fondasi: monorepo, shared, database & RPC](2026-11-26-lokta-01-foundation.md) | Seluruh siklus order (pesan → bayar → drop → ambil) berjalan & teruji di database lewat pgTAP | — | §9, §10, §11, §12 keamanan, §14 | 1 minggu (M0) |
| 2 | [Web Locker Simulator](2026-11-26-lokta-02-web-simulator.md) | Simulator kiosk (QR rotasi, kompartemen, lock/servo, ultrasonic, log) terhubung ke Supabase; unlock bisa dipicu dari SQL/console | 1 | §8.1 | 1 minggu |
| 3a | [Akses Mode 2, blokir overdue & kunci PIN](2026-11-27-lokta-03a-access-overdue.md) | Backend: token QR customer (terbit/tukar, terikat stasiun & versi), jendela akses langsung, `pay_overdue` → QR lama mati, `cancel_order`, `verify_pin` + tiket (kunci 5×/15 menit). Simulator: pemindai webcam + input manual, pesan penolakan di kiosk | 1, 2 | §6.3, §6.3a, AUTH-5, SIM-10 | 1 minggu |
| 3b | [Mobile app — Customer + Scan](2026-11-27-lokta-03b-mobile-customer.md) | Expo: login, Home, Maps + Advisor, Check Lockers, Send Package, Payment (PIN tiket), Orders, **QR akses Mode 2** (+ share), Scan kamera Mode 1 cadangan, layar bayar overdue → QR baru, push notification | 1, 2, 3a | §6.1–6.3a, §7.1–7.5, §7.8 | 2 minggu |
| 4a | [Mode kurir](2026-11-27-lokta-04a-courier.md) | Kurir di app: tugas per stasiun, ambil dari penjual (`in_transit`), sesi stasiun drop multi paket, lapor masalah + realokasi kompartemen, riwayat | 1–3b | §7.6 | 1 minggu |
| 4b | [Admin](2026-11-27-lokta-04b-admin.md) | Dashboard web + admin ringkas di app: ringkasan jaringan, stasiun/kompartemen live, anomali + resolve, remote unlock, CRUD stasiun & kurir, analitik | 1–4a | §6.4, §7.7, §8.3 | 1 minggu |
| 5a | [Live tracking & Mock E-commerce](2026-11-27-lokta-05a-tracking-ecommerce.md) | Posisi GPS kurir, Lacak paket + suhu loker di detail order, toko contoh `/shop` dengan checkout LOKTA Station Pickup dan simulasi perjalanan | 1–4b | §7.4 TRK-3/6, KUR-5, §8.2 ECO-1..3 | 1 minggu |
| 5b | Sensor, analitik & demo | Sensor suhu/energi + panel anomali simulator, utilisasi per jam, prediksi okupansi + CO₂, peta admin, minor 4b, skrip demo akhir | 1–5a | SIM-7..9, ADM-7 | 1 minggu (M4) |

## Asumsi yang dipakai (jawaban default untuk PRD §18)

Bisa diubah kapan saja; nilai-nilai ini hanya ada di satu tempat (`pricing_config` / `advisor_config` / konstanta shared).

1. **Mode scan (diputuskan user 26 Nov 2026):** customer memakai Mode 2 (QR di HP dipindai kiosk) sebagai alur utama; kurir memakai Mode 1 (kamera app memindai QR kiosk). Paket overdue: semua QR lama diblokir sampai biaya tambahan dibayar, lalu QR baru diterbitkan (PRD §6.3a). Keduanya masuk Plan 3.
2. **Tarif:** Small Rp5.000, Medium Rp8.000, Large Rp12.000; biaya layanan Rp2.000; simpan gratis 24 jam; denda overdue Rp2.000 per 12 jam berikutnya.
3. **Admin:** web dashboard lengkap + mode admin ringkas di mobile (monitor, remote unlock, resolve anomali).
4. **Tenggat:** belum diketahui → urutan plan di atas sudah memprioritaskan demo inti (Plan 1–3).
5. **Kurir:** tidak terikat ekspedisi; kolom `courier_company` opsional.
6. **Desain:** layar tanpa mockup dibuat mengikuti gaya Lampiran 8 (navy, kartu biru muda, tombol rounded).
