# LOKTA Locker Simulator (`@lokta/web`)

Simulator web untuk satu unit loker LOKTA: panel kiosk dengan QR stasiun yang berganti tiap 30 detik, kompartemen yang pintunya terbuka saat ada perintah buka, sensor paket, tombol tutup pintu, mode otomatis, dan log perangkat. Simulator login sebagai akun `device` dan memakai kontrak yang sama dengan yang nanti dipakai ESP32 (PRD §11).

## Menjalankan

```powershell
pnpm db:start                     # Supabase lokal (butuh Docker)
Copy-Item apps/web/.env.example apps/web/.env.local   # isi VITE_SUPABASE_PUBLISHABLE_KEY dari output db:start
pnpm dev:web                      # http://localhost:5173
```

Login dengan akun device dari [`supabase/README.md`](../../supabase/README.md), mis. `device-1@lokta.test` (MRT Fatmawati). Satu stasiun hanya bisa dijalankan di satu tab; buka tab lain dengan akun device lain untuk mensimulasikan beberapa stasiun.

## Test

```powershell
pnpm --filter @lokta/web test                          # unit + komponen (tanpa server)
pnpm db:reset; pnpm --filter @lokta/web test:integration   # butuh Supabase lokal, data seed segar
pnpm --filter @lokta/web build
```

## Skrip demo manual

1. Buka simulator, login `device-1@lokta.test`. Kiosk menampilkan QR dan kode manual 6 karakter; badge di kanan atas **Online**.
2. Sebagai kurir, minta pintu dibuka dengan kode manual yang tampil di kiosk. Di Studio (`http://127.0.0.1:54323` → SQL editor):
   ```sql
   select set_config('request.jwt.claims', '{"sub":"ac000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
   set local role authenticated;
   select public.request_unlock('5a000000-0000-4000-8000-000000000001', '<KODE MANUAL>');
   ```
   Jalankan ketiga baris sekaligus (satu transaksi). Pintu loker untuk order demo `LKT000101` terbuka di simulator dan log mencatat perintahnya.
3. Klik **Masukkan paket** lalu **Tutup pintu** pada loker yang terbuka → order `LKT000101` menjadi `ready_for_pickup` dan customer demo mendapat notifikasi "Your package is ready for pickup!".
4. Ulangi langkah 2 dengan `sub` customer demo (`ac000000-0000-4000-8000-000000000001`), lalu **Ambil paket** dan **Tutup pintu** → order menjadi `completed`.
5. Centang **Mode otomatis** untuk demo cepat: paket dimasukkan/diambil dan pintu ditutup otomatis setelah ±3,5 detik.

Kode manual berganti tiap 30 detik (kode sebelumnya masih diterima 5 detik); bila langkah 2 gagal `qr_expired`, ambil kode terbaru.
