# LOKTA Web — Simulator loker & Dashboard admin (`@lokta/web`)

Satu aplikasi web, dua mode menurut role akun yang login: akun `device` membuka simulator loker, akun `admin` membuka [dashboard admin](#dashboard-admin). Akun lain ditolak. Path `/shop` membuka [toko contoh](#toko-contoh-shop).

Simulator web untuk satu unit loker LOKTA: panel kiosk dengan pemindai QR customer dan **kode kurir** 6 karakter yang berganti tiap 30 detik (layar kiosk tidak menampilkan QR; loker dibuka dengan memindai QR dari app customer), kompartemen yang pintunya terbuka saat ada perintah buka, sensor paket, tombol tutup pintu, mode otomatis, dan log perangkat. Simulator login sebagai akun `device` dan memakai kontrak yang sama dengan yang nanti dipakai ESP32 (PRD §11).

## Menjalankan

```powershell
pnpm db:start                     # Supabase lokal (butuh Docker)
if (-not (Test-Path apps/web/.env.local)) { Copy-Item apps/web/.env.example apps/web/.env.local }   # sekali saja (jangan timpa file yang sudah terisi); lalu isi VITE_SUPABASE_PUBLISHABLE_KEY dari output db:start
pnpm dev:web                      # http://localhost:5173
```

Login dengan akun device dari [`supabase/README.md`](../../supabase/README.md), mis. `device-1@lokta.test` (MRT Fatmawati). Satu stasiun hanya bisa dijalankan di satu tab; buka tab lain dengan akun device lain untuk mensimulasikan beberapa stasiun.

## Dashboard admin

Login dengan `admin@lokta.test` / `admin123`. Data diperbarui live lewat Supabase Realtime (stasiun, kompartemen, anomali, order).

- **Ringkasan**: stasiun online, okupansi (terisi ÷ kompartemen yang tidak maintenance), order aktif, anomali terbuka (dan yang kritis), grafik order 7 hari terakhir (WIB).
- **Stasiun**: status online, baterai, panel surya, suhu rata-rata, okupansi, anomali. Klik nama stasiun untuk detail.
- **Detail stasiun**: grid kompartemen berwarna (abu kosong, kuning dipesan, biru terisi, merah muda lewat batas simpan, hijau pintu terbuka, merah maintenance). Klik kompartemen untuk melihat order, lama tersimpan, suhu, pintu, dan 20 event terakhir.
  - **Remote unlock** wajib alasan. Bila loker berisi paket, dialog memperingatkan bahwa menutup pintu tanpa paket akan menyelesaikan order.
  - **Set/Akhiri maintenance** wajib alasan, dan hanya untuk loker kosong.
  - **Ubah stasiun** dan **Tambah kompartemen** (nomor melanjutkan nomor tertinggi).
- **Anomali**: filter Terbuka/Semua, tanda Kritis, **Selesaikan** dengan catatan opsional. Anomali kritis baru (mis. loker offline) juga dikirim sebagai notifikasi ke semua admin.
- **Akun**: kurir dan perangkat; **Tambah akun** (password min. 8 karakter, perangkat wajib memilih stasiun yang belum punya perangkat), **Nonaktifkan/Aktifkan** (akun nonaktif tidak bisa login).
- **Audit**: 100 aksi admin terakhir beserta alasannya.

Peta stasiun, prediksi okupansi, dan estimasi CO₂ menyusul di Plan 5.

## Toko contoh (`/shop`)

Toko demo generik **Toko Contoh LOKTA** (produk dan pembayaran tidak nyata, tidak meniru marketplace mana pun) untuk memperlihatkan paket yang lahir dari belanja online (PRD §8.2).

1. Buka `http://localhost:5173/shop`, tambahkan barang ke keranjang, lalu **Checkout**. Ukuran paket mengikuti jumlah barang: 1 → Kecil, 2–3 → Sedang, 4+ → Besar.
2. Pengiriman **LOKTA Station Pickup**: daftar stasiun diurutkan AI Locker Advisor dari titik demo Jakarta Selatan. Yang teratas berlabel **Rekomendasi AI**; stasiun offline atau penuh tidak bisa dipilih.
3. Masukkan akun customer LOKTA (`customer@lokta.test`), lalu **Bayar & pesan**. Order dibuat langsung lunas (dibayar di toko, LOKTA Credit tidak terpotong) dan muncul di app customer.
4. **Simulasikan perjalanan paket** menambah satu titik per tekan: Pusat Sortir → Transit Hub → Menuju stasiun. Titik ini tampil di **Lacak paket** app customer. Setelah itu paket menunggu kurir menaruhnya lewat sesi stasiun.

Stasiun seed menjadi offline ±45 detik setelah `pnpm db:reset` bila tidak ada simulator; jalankan simulator `device-1` agar MRT Fatmawati tetap online.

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

## Demo Mode 2 (QR pelanggan) & overdue

Customer menunjukkan QR dari HP, lalu kiosk memindainya dengan webcam (tombol **Pindai QR pelanggan**). Tanpa HP, tempel isi QR ke kolom **Kode akses** lalu klik **Buka**. Semua SQL di bawah dijalankan di Studio sebagai satu blok, dengan peran customer demo:

```sql
select set_config('request.jwt.claims', '{"sub":"ac000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
-- lalu salah satu perintah di bawah
```

1. **QR membuka loker yang benar.** Login simulator `device-1@lokta.test` (MRT Fatmawati), lalu jalankan
   `select public.issue_access_token((select id from orders where code = 'LKT000103')) ->> 'qr';`
   Tempel hasilnya, maka loker #1 terbuka. Klik **Ambil paket** lalu **Tutup pintu**, dan order menjadi `completed`.
2. **Stasiun salah.** Tempel QR yang sama di simulator `device-2@lokta.test` (MRT Cipete Raya). Kiosk menampilkan *"Paket ini tidak berada di stasiun ini"*.
3. **Overdue memblokir QR yang sudah disimpan.** Login `device-2@lokta.test`, terbitkan QR untuk `LKT000104`, lalu (sebagai `postgres`, tanpa `set local role`) mundurkan waktunya:
   `update orders set ready_at = now() - interval '25 hours' where code = 'LKT000104';`
   Tempel QR tadi, maka kiosk menampilkan *"Biaya penyimpanan tambahan belum dibayar"*.
4. **Bayar, QR lama mati, QR baru membuka.** Sebagai customer:
   `select public.pay_overdue((select id from orders where code = 'LKT000104'), 'lokta_credit', public.verify_pin('123456') ->> 'ticket');`
   Tempel QR lama, maka kiosk menampilkan *"QR ini sudah tidak berlaku"*. Terbitkan QR baru (seperti langkah 1) dan tempel, maka loker terbuka.

Webcam hanya bisa dipakai di browser biasa yang mengizinkan kamera; bila izin ditolak, kiosk menampilkan *"Izin kamera ditolak — gunakan kode akses"*.
