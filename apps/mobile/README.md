# LOKTA — App Mobile Customer, Kurir & Admin (`@lokta/mobile`)

App Expo (SDK 58, Expo Router). Mode dipilih dari role akun: customer, kurir, admin, atau ditolak (akun perangkat memakai simulator).

Untuk customer:
- daftar/masuk;
- Home;
- peta loker dengan AI Locker Advisor;
- Kirim Paket dan pembayaran (LOKTA Credit + PIN, atau e-wallet simulasi);
- Pesanan Saya;
- **QR akses Mode 2** yang dipindai kiosk, tetap tampil saat offline dan bisa dibagikan;
- bayar biaya penyimpanan (overdue) untuk mendapat QR baru;
- Pindai kamera (Mode 1) sebagai cadangan;
- **Lacak paket** di detail order: peta rute (penjual → titik perjalanan → posisi kurir → stasiun), perkiraan tiba kurir, dan suhu loker setelah paket tersimpan;
- notifikasi.

Untuk kurir (lihat [Mode kurir](#mode-kurir)):
- **Tugas** per stasiun, dengan Navigasi (Google Maps) dan **Sudah diambil dari penjual**;
- **sesi stasiun**: sekali pindai kiosk, lalu buka loker satu per satu untuk beberapa paket;
- **Laporkan masalah**: kompartemen rusak atau paket tidak muat, dan paket dipindah ke loker lain;
- **Berbagi lokasi**: saat membawa paket (`in_transit`) dan app terbuka, posisi dikirim paling sering tiap 15 detik / 50 m untuk Lacak paket penerima. Izin lokasi ditolak tidak menghalangi tugas.
- **Riwayat** dan Profil.

Untuk admin (mode ringkas; dashboard lengkap ada di web, lihat `apps/web/README.md`):
- **Ringkasan**: stasiun online, okupansi, order aktif, anomali terbuka, dan daftar anomali dengan **Selesaikan**. Notifikasi anomali kritis memperbarui layar ini.
- **Stasiun** → grid kompartemen → ketuk loker → **Remote unlock** atau **Set/Akhiri maintenance**, keduanya wajib alasan.

## Menjalankan

Butuh Supabase lokal (`pnpm db:start`, lihat [`supabase/README.md`](../../supabase/README.md)).

```powershell
if (-not (Test-Path apps/mobile/.env.local)) { Copy-Item apps/mobile/.env.example apps/mobile/.env.local }   # sekali saja; lalu isi EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY dari output db:start
pnpm dev:mobile:web      # di browser (peta diganti daftar stasiun)
pnpm dev:mobile          # Expo Go di HP: pindai QR di terminal
```

### Di HP (Expo Go)

1. HP dan laptop harus di Wi-Fi yang sama.
2. Biarkan `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` di `.env.local`. Saat dibuka dari Expo Go, app otomatis memakai IP laptop tempat app dimuat, jadi tidak perlu diubah walau IP Wi-Fi berganti. Yang perlu disesuaikan hanya `REACT_NATIVE_PACKAGER_HOSTNAME` di langkah 4 (cek IP Wi-Fi dengan `ipconfig`).
3. Izinkan port 54321 di Windows Firewall bila HP tidak bisa terhubung.
4. Jalankan dengan IP Wi-Fi laptop saat ini (agar Expo tidak memilih adaptor virtual), lalu pindai QR Expo dengan aplikasi Expo Go:
   ```powershell
   $env:REACT_NATIVE_PACKAGER_HOSTNAME = "<IP Wi-Fi>"; pnpm dev:mobile
   ```
   Jaringan kampus/kantor sering memblokir antar-perangkat; bila HP tetap tidak terhubung, pakai hotspot HP.

Notifikasi push jarak jauh membutuhkan akun/proyek EAS milik Anda dan belum termasuk di sini. Saat app terbuka, notifikasi tampil lewat realtime dan notifikasi lokal.

## Akun demo

- Customer: `customer@lokta.test`, password `customer123`, PIN LOKTA Credit `123456`, saldo Rp150.000.
- Kurir: `courier@lokta.test`, password `courier123`.
- Admin: `admin@lokta.test`, password `admin123`.

Daftar akun lengkap ada di `supabase/README.md`.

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
3. Kurir menaruh paket lewat [Mode kurir](#mode-kurir) (di tab browser lain). Detail order di app customer berubah menjadi **Siap diambil** tanpa refresh.
4. Di app tekan **Tampilkan QR**. Di mode dev, teks QR tampil di bawah gambar; tempel teks itu ke **Kode akses** di simulator. Loker terbuka. Klik **Ambil paket**, lalu **Tutup pintu**, dan layar QR di app berubah menjadi **Paket sudah diambil**.
5. Untuk overdue, mundurkan `ready_at` sebuah order lebih dari 24 jam, lalu buka QR-nya. App menampilkan kartu **Bayar Rp2.000**. Setelah bayar, muncul QR baru dengan banner **QR baru tersedia**, dan QR baru ini membuka loker di simulator.

## Mode kurir

Demo dengan data seed: `LKT000101` (Shopee Products, Sedang) masih di penjual dan akan ditaruh di MRT Fatmawati.

1. Jalankan simulator (`pnpm dev:web`) dan login `device-1@lokta.test` (MRT Fatmawati).
2. Di app, masuk sebagai `courier@lokta.test`. App langsung membuka **Tugas**: kartu MRT Fatmawati berisi `LKT000101`.
3. Tekan **Sudah diambil dari penjual**. Status menjadi **Dalam perjalanan**, dan customer mendapat notifikasi "paket dalam perjalanan".
4. Tekan **Mulai di stasiun**, lalu ketik **Kode kurir** 6 karakter yang tampil di layar kiosk simulator ke **Kode manual dari layar loker**, lalu **Mulai sesi**. (Layar kiosk tidak lagi menampilkan QR: loker dibuka dengan memindai QR customer.)
5. Tekan **Buka loker #N**. Di simulator klik **Masukkan paket**, lalu **Tutup pintu**. Di app, baris paket berubah menjadi ✓ **Paket tersimpan** tanpa refresh, dan ringkasan menjadi "1 dari 1 paket tersimpan".
6. Keluar, lalu masuk sebagai customer. Order `LKT000101` sekarang **Siap diambil**.

Catatan:
- Kode kiosk berganti tiap 30 detik. Buka loker pertama memberi app *ticket stasiun* (10 menit), sehingga paket berikutnya tetap bisa dibuka tanpa memindai ulang. Setelah 10 menit sejak pindai, app menampilkan **Kode kiosk sudah berganti — pindai ulang**; paket yang sudah tersimpan tetap di daftar.
- **Laporkan masalah → Paket tidak muat** memindah paket ke ukuran berikutnya, dan **Kompartemen rusak** memindahnya ke loker lain dengan ukuran sama. Loker yang rusak masuk maintenance. Bila tidak ada loker pengganti, app menampilkan **Tidak ada loker pengganti — hubungi operator**. Laporan tetap tercatat sebagai anomali untuk operator.
- QR stasiun lain ditolak dengan **QR ini milik stasiun lain**.

## Lacak paket

- Posisi kurir hanya terlihat oleh penerima order itu, hanya saat paket `in_transit`, dan hanya bila posisinya ≤ 10 menit. Tidak ada riwayat jejak yang disimpan.
- Perkiraan tiba = jarak garis lurus ÷ 25 km/jam. Di app native peta memakai `react-native-maps`; di web memakai gambar rute sederhana (tanpa tile peta pihak ketiga).
- Demo tanpa izin lokasi peramban: kirim posisi kurir dari skrip lokal dengan RPC `courier_update_location(lat, lng)` sebagai `courier@lokta.test`.

## Checklist di HP (untuk dicoba manual)

- [ ] **Pindai → Pindai loker:** ketik kode kurir/kode manual dari layar kiosk, lalu loker di simulator terbuka.
- [ ] **QR Mode 2:** QR di HP dipindai webcam simulator (**Pindai QR pelanggan**).
- [ ] **Offline:** buka QR sekali saat online, nyalakan mode pesawat, lalu buka lagi. QR tetap tampil dengan label *"Ditampilkan dari penyimpanan perangkat"*.
- [ ] **Bagikan:** QR dikirim sebagai gambar (mis. ke WhatsApp), lalu dipindai dari HP lain di kiosk.
- [ ] **Izin kamera ditolak:** kode manual tetap bisa dipakai.
- [ ] **Lokasi kurir:** dengan izin lokasi, kurir yang membawa paket muncul di Lacak paket penerima dan bergerak tiap ±15 detik.
- [ ] **Kurir di HP:** sesi stasiun dengan kode kurir dari kiosk, lalu dua paket dibuka berurutan dengan satu kali masuk sesi.
- [ ] **Izin lokasi:** daftar stasiun diurutkan dari lokasi Anda; bila ditolak, dari Jakarta Selatan.
