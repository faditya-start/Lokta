# LOKTA — App Mobile Customer (`@lokta/mobile`)

App Expo (SDK 58, Expo Router) untuk customer LOKTA:
- daftar/masuk;
- Home;
- peta loker dengan AI Locker Advisor;
- Kirim Paket dan pembayaran (LOKTA Credit + PIN, atau e-wallet simulasi);
- Pesanan Saya;
- **QR akses Mode 2** yang dipindai kiosk, tetap tampil saat offline dan bisa dibagikan;
- bayar biaya penyimpanan (overdue) untuk mendapat QR baru;
- Pindai kamera (Mode 1) sebagai cadangan;
- notifikasi.

## Menjalankan

Butuh Supabase lokal (`pnpm db:start`, lihat [`supabase/README.md`](../../supabase/README.md)).

```powershell
Copy-Item apps/mobile/.env.example apps/mobile/.env.local   # isi EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY dari output db:start
pnpm dev:mobile:web      # di browser (peta diganti daftar stasiun)
pnpm dev:mobile          # Expo Go di HP: pindai QR di terminal
```

### Di HP (Expo Go)

1. HP dan laptop harus di Wi-Fi yang sama.
2. Di `.env.local`, ganti `EXPO_PUBLIC_SUPABASE_URL` dengan IP LAN laptop, mis. `http://192.168.1.10:54321` (bukan `127.0.0.1`). Cek IP dengan `ipconfig`.
3. Izinkan port 54321 di Windows Firewall bila HP tidak bisa terhubung.
4. Jalankan `pnpm dev:mobile`, lalu pindai QR Expo dengan aplikasi Expo Go.

Notifikasi push jarak jauh membutuhkan akun/proyek EAS milik Anda dan belum termasuk di sini. Saat app terbuka, notifikasi tampil lewat realtime dan notifikasi lokal.

## Akun demo

`customer@lokta.test`, password `lokta-demo-123`, PIN LOKTA Credit `123456`, saldo Rp150.000. Daftar akun lengkap ada di `supabase/README.md`.

## Test

```powershell
pnpm --filter @lokta/mobile test              # layar & logika, memakai FakeLoktaApi (tanpa server)
pnpm db:reset; pnpm --filter @lokta/mobile test:integration   # LoktaApi asli ke Supabase lokal
pnpm --filter @lokta/mobile typecheck
pnpm --filter @lokta/mobile export:check      # build web
```

## Demo end-to-end bersama simulator

1. Jalankan simulator (`pnpm dev:web`) dan login `device-1@lokta.test`, agar MRT Fatmawati online. Stasiun tanpa simulator dianggap offline dan tidak direkomendasikan.
2. Di app, masuk sebagai customer, buka **Peta**, pilih **MRT Fatmawati**, lalu **Pilih Loker** (Sedang). Isi resi, tekan **Lanjut ke Pembayaran**, lalu **Bayar Sekarang** dengan PIN `123456`.
3. Kurir membuka loker. Di Studio SQL, sebagai kurir, jalankan `request_unlock(<stasiun>, <kode kiosk>, <id order>)` (lihat `apps/web/README.md`). Di simulator klik **Masukkan paket**, lalu **Tutup pintu**. Detail order di app berubah menjadi **Siap diambil** tanpa refresh.
4. Di app tekan **Tampilkan QR**. Di mode dev, teks QR tampil di bawah gambar; tempel teks itu ke **Kode akses** di simulator. Loker terbuka. Klik **Ambil paket**, lalu **Tutup pintu**, dan layar QR di app berubah menjadi **Paket sudah diambil**.
5. Untuk overdue, mundurkan `ready_at` sebuah order lebih dari 24 jam, lalu buka QR-nya. App menampilkan kartu **Bayar Rp2.000**. Setelah bayar, muncul QR baru dengan banner **QR baru tersedia**, dan QR baru ini membuka loker di simulator.

## Checklist di HP (untuk dicoba manual)

- [ ] **Pindai → Pindai loker:** kamera memindai QR kiosk di layar laptop, lalu loker di simulator terbuka.
- [ ] **QR Mode 2:** QR di HP dipindai webcam simulator (**Pindai QR pelanggan**).
- [ ] **Offline:** buka QR sekali saat online, nyalakan mode pesawat, lalu buka lagi. QR tetap tampil dengan label *"Ditampilkan dari penyimpanan perangkat"*.
- [ ] **Bagikan:** QR dikirim sebagai gambar (mis. ke WhatsApp), lalu dipindai dari HP lain di kiosk.
- [ ] **Izin kamera ditolak:** kode manual tetap bisa dipakai.
- [ ] **Izin lokasi:** daftar stasiun diurutkan dari lokasi Anda; bila ditolak, dari Jakarta Selatan.
