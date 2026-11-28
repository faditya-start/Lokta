# Demo singkat LOKTA untuk juri (± 2 menit)

Inti demo: **tunjukkan QR di HP → loker terbuka**. Laptop menjadi loker (simulator di layar + webcam sebagai pemindai), HP menjadi app penerima.

## Akun yang dipakai

| Perangkat | Akun | Password |
|---|---|---|
| Laptop (simulator loker) | `device-1@lokta.test` | `device123` |
| HP (app LOKTA) | `customer@lokta.test` | `customer123` |

Tiga paket siap demo, semuanya **Siap diambil** di **MRT Fatmawati** milik `customer@lokta.test` (demo bisa diulang 3 kali tanpa reset):

| Paket | Nama | Loker |
|---|---|---|
| **LKT000103** | Package From Nilla | #1 |
| **LKT000107** | Paket Buku Kuliah | #2 |
| **LKT000108** | Paket Aksesoris HP | #3 |

## Persiapan (pada hari demo, ± 10 menit sebelum tampil)

Jalankan dari folder `C:\applications\lokta`.

1. Buka **Docker Desktop**, tunggu sampai berjalan.
2. Siapkan data demo yang bersih (wajib di hari yang sama: paket demo gratis disimpan 24 jam, setelah itu QR-nya diblokir sampai biaya tambahan dibayar):
   ```powershell
   pnpm db:start
   pnpm db:reset
   ```
3. Jalankan web simulator (terminal baru):
   ```powershell
   pnpm dev:web
   ```
   Buka `http://localhost:5173` → login `device-1@lokta.test`. Status harus **Online**.
4. Di simulator: klik **Pindai QR pelanggan**, izinkan kamera. Nyalakan **Mode otomatis** (paket otomatis diambil dan pintu tertutup sendiri, jadi demo tidak perlu klik tambahan).
5. Jalankan app untuk HP (terminal baru; ganti IP bila Wi-Fi berganti, cek dengan `ipconfig`):
   ```powershell
   $env:REACT_NATIVE_PACKAGER_HOSTNAME = "<IP Wi-Fi laptop>"; pnpm dev:mobile
   ```
   Di HP: buka **Expo Go**, pindai QR di terminal, login `customer@lokta.test`.
6. Di HP: di **Beranda**, tiga paket (LKT000103, LKT000107, LKT000108) tampil dengan tombol **Tampilkan QR**. Buka satu untuk memastikan QR muncul, lalu kembali.
7. Naikkan kecerahan layar HP ke maksimal (webcam lebih mudah membaca QR).

> Laptop dan HP harus di Wi-Fi yang sama. Bila HP tidak bisa terhubung, lihat bagian firewall di `apps/mobile/README.md`, atau pakai hotspot HP.

## Saat demo di depan juri

1. **Tunjukkan layar laptop:** "Ini loker LOKTA di MRT Fatmawati. Layar kiosk, 16 kompartemen, statusnya online."
2. **Tunjukkan HP:** "Paket saya sudah tiba. App memberi tahu, dan di sini ada QR akses."
   Tekan **Tampilkan QR** pada salah satu paket (mis. LKT000103).
3. **Arahkan layar HP ke webcam laptop** (± 20–30 cm).
4. **Loker paket itu terbuka** di simulator (LKT000103 → #1, LKT000107 → #2, LKT000108 → #3) (animasi pintu + log "Pintu loker #1 terbuka"). Dengan Mode otomatis, paket diambil dan pintu tertutup sendiri dalam beberapa detik.
5. **Tunjukkan HP lagi:** layar QR berubah menjadi **Paket sudah diambil** tanpa disentuh.

Kalimat penutup yang bisa dipakai: "QR ini hanya berlaku untuk stasiun ini dan untuk paket ini. Bila paket terlalu lama di loker, QR lama otomatis diblokir sampai biaya penyimpanan dibayar, lalu terbit QR baru."

## Bila ada kendala

| Kendala | Solusi cepat |
|---|---|
| Webcam tidak membaca QR | Di HP, di bawah gambar QR ada teks `LOKTA:A:lk_…` (mode dev). Salin teks itu ke kolom **Kode akses** di simulator, klik **Buka**. |
| HP tidak bisa login / tidak terhubung | Buka app di laptop: tekan `w` di terminal `pnpm dev:mobile`, login customer di browser, lalu pakai cara teks di atas. |
| Simulator **Offline** | Logout lalu login lagi `device-1@lokta.test`. |
| QR tertulis **diblokir / biaya penyimpanan** | Data sudah lewat 24 jam: jalankan `pnpm db:reset`, lalu login ulang simulator dan app. |
| Pintu tidak terbuka, simulator menolak QR | Pastikan simulator login sebagai `device-1` (MRT Fatmawati); QR ketiga paket demo hanya berlaku di stasiun itu. |

## Ingin mengulang demo

Ada tiga paket, jadi demo bisa diulang tiga kali (pakai paket berikutnya). Setelah ketiganya diambil, kembalikan data demo:

```powershell
pnpm db:reset
```

Lalu login ulang simulator (`device-1@lokta.test` / `device123`) dan app di HP (`customer@lokta.test` / `customer123`). `db:reset` mengembalikan semua data demo dan mengeluarkan semua akun.

## Demo cadangan: HP memindai loker (Mode 1)

Bila webcam laptop bermasalah: di HP buka tab **Pindai → Pindai loker**, pilih **MRT Fatmawati**, ketik **Kode kurir** 6 karakter yang tampil di layar kiosk, lalu **Buka loker**. Bila ada beberapa paket di stasiun itu, app menanyakan paket mana yang diambil.
