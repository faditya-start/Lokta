# PRD — LOKTA Smart Parcel Locker (Mobile App + Web Locker Simulator)

| | |
|---|---|
| **Produk** | LOKTA — Smart Logistics Ecosystem |
| **Versi dokumen** | v0.1 (draft) |
| **Tanggal** | 26 November 2026 |
| **Pemilik produk** | CEO & CTO LOKTA |
| **Sumber** | Proposal Gema Aksara Vol 6.0 — Business Plan Competition 2026 (UPN "Veteran" Jakarta), Lampiran 8 (Design Mockup), Lampiran 9–10 (Prototipe & Komponen Loker) |
| **Status** | Untuk review tim |

---

## 1. Ringkasan

LOKTA adalah jaringan *smart parcel locker* berbasis IoT + AI yang memungkinkan paket diterima, disimpan, dan diambil secara mandiri dengan kode QR. Proyek ini membangun:

1. **Aplikasi mobile LOKTA** (React Native / Expo) untuk tiga peran: **Penerima (Customer)**, **Kurir**, dan **Admin/Operator**.
2. **Web Locker Simulator** yang meniru unit loker fisik (layar kiosk, kompartemen, kunci elektronik, servo, sensor ultrasonik, sensor suhu, panel surya & baterai) sehingga seluruh alur dapat didemokan **tanpa perangkat keras**.
3. **Backend Supabase** (Auth, Postgres, Realtime, Edge Functions) yang menghubungkan app dan simulator secara *real-time*.

Ketika pengguna menekan tombol **Scan** di app, kamera terbuka, memindai QR yang tampil di layar kiosk simulator, lalu kompartemen di simulator terbuka secara animasi — persis seperti di lokasi nyata.

## 2. Latar Belakang & Masalah

- *Last-mile delivery* menyumbang ±53% biaya logistik; kegagalan penerimaan menyebabkan pengiriman ulang, tambahan emisi, dan keluhan.
- Konsumen khawatir paket hilang/rusak saat tidak di rumah dan bergantung pada satpam/tetangga.
- Titik ambil konvensional terbatas jam operasional dan satu penyedia.

LOKTA menjawab dengan loker yang bisa diakses 24/7 via QR, notifikasi real-time, dan **AI Locker Advisor** yang merekomendasikan loker berdasarkan jarak, peluang ketersediaan, dan keamanan lokasi.

## 3. Tujuan & Non-Tujuan

### 3.1 Tujuan (MVP)
- G1. Pengguna dapat memilih loker lewat peta, memesan kompartemen, membayar (simulasi), dan mengambil paket dengan scan QR.
- G2. Kurir dapat menaruh (drop-off) paket ke kompartemen yang sudah direservasi via scan QR.
- G3. Admin dapat memantau status loker, sensor, energi, dan anomali secara real-time.
- G4. Web simulator mereplikasi perilaku loker fisik secara meyakinkan untuk demo/pilot dan pengujian alur end-to-end.
- G5. AI Locker Advisor versi awal (aturan terbobot) memberi skor & rekomendasi loker.

### 3.2 Non-Tujuan (di luar MVP)
- Integrasi firmware ESP32 / loker fisik sungguhan (disiapkan antarmukanya saja, lihat §11).
- Payment gateway sungguhan (Dana, GoPay, ShopeePay disimulasikan).
- Integrasi API resmi e-commerce/ekspedisi (disimulasikan lewat halaman *Mock Checkout*).
- Model machine learning terlatih (fase berikutnya setelah data pilot).
- Program loyalitas lengkap (poin/reward) — hanya placeholder promo.

## 4. Persona & Peran

| Peran | Deskripsi | Platform |
|---|---|---|
| **Customer (Penerima)** | Gen Z/Milenial urban, pekerja kantor, penghuni apartemen, pengguna KRL/MRT. Ingin paket aman & fleksibel diambil. | Mobile app |
| **Kurir** | Kurir mitra ekspedisi yang mengantar paket ke stasiun LOKTA. | Mobile app (mode kurir) |
| **Admin / Operator** | Tim operasional LOKTA (COO) yang memantau jaringan loker, pemeliharaan, dan anomali. | Mobile app (mode admin) + Web dashboard |
| **Demo Operator** | Orang yang menjalankan simulator saat demo (memicu sensor, anomali, dsb.). | Web simulator |

Satu akun memiliki satu `role` (`customer` | `courier` | `admin`). Setelah login, app menampilkan navigasi sesuai role.

## 5. Ruang Lingkup Sistem

```
┌────────────────────┐        ┌────────────────────────┐        ┌──────────────────────────┐
│  Mobile App (Expo) │◄──────►│        Supabase        │◄──────►│  Web App (React + Vite)  │
│  - Customer        │  REST/ │  Auth · Postgres · RLS │ Realtime│  - Locker Simulator      │
│  - Kurir           │Realtime│  Realtime · Edge Fn    │        │  - Admin Dashboard       │
│  - Admin           │        │  Storage · Cron        │        │  - Mock E-commerce       │
└────────────────────┘        └────────────────────────┘        └──────────────────────────┘
        ▲ kamera scan QR kiosk                                     ▲ webcam scan QR app (opsional)
```

## 6. Alur Utama (User Flows)

### 6.1 Alur A — Terima paket dari e-commerce (alur inti)
1. Customer checkout di **Mock E-commerce** (web) → memilih opsi pengiriman **"LOKTA Station Pickup — Ambil dengan kode QR"** (meniru Lampiran 8, "Integrasi dari e-commerce").
2. Saat memilih, AI Locker Advisor menampilkan 3 rekomendasi stasiun; customer memilih satu.
3. Sistem membuat **order** + mereservasi **kompartemen** sesuai ukuran paket (S/M/L). Status: `awaiting_dropoff`.
4. Kurir melihat tugas di app → menuju stasiun → **Scan** QR kiosk → kompartemen terbuka (servo mendorong pintu) → kurir menaruh paket → sensor ultrasonik mendeteksi paket → pintu ditutup & terkunci.
5. Status order → `ready_for_pickup`; customer menerima **notifikasi push**: "Your package is ready for pickup! Locker #13 at MRT Fatmawati".
6. Customer datang → tekan **Scan** di app → kamera membuka → scan QR kiosk → konfirmasi order yang diambil → kompartemen terbuka → paket diambil → sensor mendeteksi kosong → pintu terkunci.
7. Status → `picked_up` → `completed`. Kompartemen kembali `available`.

### 6.2 Alur B — Send Package (sesuai mockup "Send Package")
1. Customer membuka **Maps** → memilih stasiun → **Check Lockers** (jumlah tersedia) → **Choose Lockers**.
2. Form **Send Package**: Package ID / nomor resi, ukuran loker (Small/Medium/Large dengan dimensi), waktu ambil (pickup window), kode promo.
3. **Payment**: ringkasan (total belanja, biaya pengiriman, biaya layanan), batas waktu bayar (countdown), metode: LOKTA Credit (saldo), Dana, GoPay, ShopeePay (semua simulasi). LOKTA Credit memakai **PIN 6 digit**.
4. **Payment Successful** → "What's Next?" → paket siap di-drop di stasiun terpilih; QR dapat **di-share** ke penerima lain.
5. Selanjutnya sama seperti Alur A langkah 4–7.

### 6.3 Alur Scan (detail — inti simulasi)
Dua mode didukung (keputusan 26 Nov 2026):
- **Customer → Mode 2 (Show QR) sebagai alur utama**: sesuai mockup "Scan this QR Code to access your Locker" dan komponen *QR Scanner* di Lampiran 10, tetap bisa dipakai saat sinyal HP buruk di lokasi, dan QR bisa di-*share* ke penerima yang tidak punya aplikasi.
- **Kurir → Mode 1 (Scan-to-Open)**: kurir selalu memakai aplikasi dan butuh bukti hadir yang kuat (QR kiosk berganti tiap 30 detik). Mode 1 juga tersedia untuk customer sebagai cadangan.

Bagaimana loker tahu scan itu untuk dia: hanya ada satu QR/pemindai per unit (di kiosk); server mencocokkan **siapa** (login user, atau token order) dengan **di mana** (QR stasiun, atau akun perangkat yang memindai), lalu memilih kompartemen dari order. Token yang dipindai di stasiun lain ditolak.

**Mode 1 — Scan-to-Open (app memindai kiosk)**
1. Layar kiosk simulator menampilkan **QR stasiun dinamis** berisi `station_id` + `nonce` yang berganti setiap 30 detik (mencegah QR difoto & dipakai ulang).
2. User menekan tombol **Scan** (tombol tengah bottom nav) → izin kamera diminta (jika belum) → kamera terbuka dengan *viewfinder* dan petunjuk "Arahkan kamera ke QR di layar loker".
3. App membaca QR → memanggil Edge Function `unlock-request` dengan `{station_id, nonce, order_id?}`.
4. Server memvalidasi: nonce valid & belum kedaluwarsa; user berhak atas order di stasiun tersebut; status order sesuai peran (kurir → `awaiting_dropoff`, customer → `ready_for_pickup`).
5. Jika user punya >1 order di stasiun itu, app menampilkan daftar untuk dipilih.
6. Server membuat **unlock command** → simulator menerima via Realtime → animasi pintu kompartemen terbuka + LED hijau + suara klik.
7. App menampilkan layar "Loker #13 terbuka — ambil paket Anda & tutup pintu" dengan status live (pintu terbuka → paket terdeteksi/terambil → pintu terkunci).

**Mode 2 — Show QR (kiosk memindai app)** — sesuai mockup "Your Package is Ready!"
1. App menampilkan **QR akses** order: token acak yang disimpan server sebagai hash, **berlaku sampai masa simpan (gratis atau yang sudah dibayar) berakhir**, dan dicabut otomatis saat versi akses order naik (setelah biaya overdue dibayar). QR boleh disimpan atau di-share; kiosk tetap menolaknya bila stasiunnya salah, versinya lama, atau masa simpannya habis.
2. Simulator kiosk memakai **webcam laptop** (atau input manual token untuk fallback) untuk memindai QR.
3. Server memvalidasi token → kompartemen terbuka → alur selanjutnya sama.

**Kasus gagal (harus ditangani):** izin kamera ditolak (tampilkan cara mengaktifkan + opsi input kode manual), QR bukan milik LOKTA, QR kedaluwarsa, order tidak di stasiun ini, tidak ada order aktif, kompartemen gagal terbuka (anomali), jaringan terputus (retry), pintu tidak ditutup > 60 detik (peringatan + notifikasi).

### 6.3a Paket melewati batas simpan (overdue)
Keputusan 26 Nov 2026: setelah masa simpan gratis habis, **akses diblokir sampai biaya tambahan dibayar**.
1. Order `ready_for_pickup` yang melewati `free_storage_hours` (default 24 jam) berubah menjadi `overdue`; customer mendapat notifikasi.
2. Sejak itu **semua QR/akses lama order tersebut tidak berlaku** — termasuk QR Mode 2 yang sudah disimpan/di-screenshot atau di-share, dan `request_unlock` Mode 1. Kiosk menampilkan "Biaya penyimpanan tambahan belum dibayar".
3. Biaya = `overdue_fee` per blok `overdue_block_hours` yang sudah berjalan (default Rp2.000 per 12 jam), dihitung server saat dibayar. Bila sisa waktu blok berjalan kurang dari `overdue_min_grace_minutes` (default 30 menit), blok berikutnya ikut ditagih, agar setelah membayar selalu ada minimal 30 menit untuk mengambil paket.
4. Setelah biaya dibayar (LOKTA Credit + PIN atau e-wallet simulasi), app menerbitkan **QR baru**; order tetap bisa diambil. Bila paket tetap tidak diambil, biaya terus bertambah per blok dan QR baru kembali diblokir sampai blok berikutnya dibayar.
5. Mekanisme teknis: setiap order punya `access_version`; token Mode 2 memuat versi itu. Pembayaran overdue menaikkan versi, sehingga token lama otomatis ditolak (`access_revoked`); di luar masa simpan semua token ditolak `overdue_fee_unpaid`. Menerbitkan QR baru **tidak** menaikkan versi, supaya QR yang sudah di-share tetap berlaku. Konsekuensinya: QR yang bocor tetap bisa membuka loker sampai masa simpan habis atau biaya overdue dibayar (fitur "cabut QR" belum ada).

### 6.4 Alur Admin
- Melihat semua stasiun di peta/daftar dengan indikator: okupansi, online/offline, baterai, suhu, anomali.
- Detail stasiun → grid kompartemen (warna status) → riwayat event.
- Aksi: **remote unlock** (dengan alasan wajib), set kompartemen `maintenance`, tandai anomali selesai.
- Menerima notifikasi untuk anomali kritis (pintu dipaksa, suhu tinggi, baterai rendah, paket melewati batas waktu penyimpanan).

## 7. Kebutuhan Fungsional

Prioritas: **P0** = wajib MVP, **P1** = sebaiknya ada, **P2** = nanti.

### 7.1 Autentikasi & Profil
| ID | Kebutuhan | Prio |
|---|---|---|
| AUTH-1 | Daftar dengan nama, email, no. telepon, password (Supabase Auth). | P0 |
| AUTH-2 | Login email + password; sesi persisten. | P0 |
| AUTH-3 | Role ditentukan di `profiles.role`; akun kurir & admin dibuat oleh admin/seed. | P0 |
| AUTH-4 | Profil: foto, nama pengguna, email, telepon, alamat; menu Notification, Privacy & Security, Language (ID/EN), Report, Logout. | P0 |
| AUTH-5 | Atur/ubah PIN 6 digit untuk LOKTA Credit. | P0 |
| AUTH-6 | Login OTP via nomor telepon. | P2 |

### 7.2 Customer — Home, Maps & AI Locker Advisor
| ID | Kebutuhan | Prio |
|---|---|---|
| CUS-1 | **Home Dashboard** (belum ada desain): sapaan, saldo LOKTA Credit, paket aktif (kartu status), rekomendasi loker terdekat, promo, pintasan Send Package. | P0 |
| CUS-2 | **Maps**: peta dengan pin stasiun; bottom sheet berisi daftar stasiun (nama, jarak, jumlah loker tersedia), pencarian & filter. | P0 |
| CUS-3 | **AI Locker Advisor**: setiap stasiun mendapat skor & label ("Direkomendasikan", "Hampir penuh", dll.) beserta alasan singkat. Keputusan tetap di user. | P0 |
| CUS-4 | **Check Lockers**: stasiun terpilih, tombol Change, ketersediaan per ukuran, tombol Choose Lockers. | P0 |
| CUS-5 | Izin lokasi; jika ditolak, gunakan lokasi default (mis. Jakarta Selatan) dan urutkan alfabetis. | P0 |

### 7.3 Customer — Order & Pembayaran
| ID | Kebutuhan | Prio |
|---|---|---|
| ORD-1 | Form **Send Package** (Package ID, ukuran S/M/L dengan dimensi & contoh barang, pickup time, promo code, total). | P0 |
| ORD-2 | Reservasi kompartemen ditahan selama 15 menit menunggu pembayaran; dilepas otomatis bila kedaluwarsa. | P0 |
| ORD-3 | **Payment**: rincian, countdown, pilihan metode; LOKTA Credit dengan PIN; e-wallet lain disimulasikan (layar "redirect" → sukses/gagal). | P0 |
| ORD-4 | **Payment Status**: sukses/gagal, "What's Next?", View Details, Back to Home. | P0 |
| ORD-5 | Top up LOKTA Credit (simulasi). | P1 |
| ORD-6 | Tarif: dasar per ukuran + tarif progresif bila disimpan melewati batas gratis (mis. 24 jam). | P1 |
| ORD-7 | Kode promo (diskon persen/nominal, validasi kedaluwarsa). | P1 |

### 7.4 Customer — Orders, Tracking & QR
| ID | Kebutuhan | Prio |
|---|---|---|
| TRK-1 | **My Orders** dengan tab All / In Transit / Pick Up / Completed beserta badge jumlah. | P0 |
| TRK-2 | **Order Detail**: produk, toko, estimasi tiba, asal–tujuan, total biaya, metode pengiriman, Live Tracking, "View on [toko]". | P0 |
| TRK-3 | **Live Tracking**: peta dengan rute & posisi paket (posisi kurir disimulasikan/di-update dari app kurir), timeline Detail Status. | P0 |
| TRK-4 | **Kode Akses (QR)**: "Your Package is Ready!", QR, tombol Share, detail paket (stasiun, nomor loker, jam ambil). | P0 |
| TRK-5 | Share akses ke orang lain (link/QR) agar penerima lain dapat mengambil. | P1 |
| TRK-6 | Info suhu di dalam kompartemen (dari thermal sensor) di detail order. | P1 |

### 7.5 Scan (semua peran)
| ID | Kebutuhan | Prio |
|---|---|---|
| SCN-1 | Tombol Scan menonjol di tengah bottom nav; membuka kamera (`expo-camera`, scan QR). | P0 |
| SCN-2 | Permintaan izin kamera dengan penjelasan; fallback input kode manual 6 karakter yang tampil di kiosk. | P0 |
| SCN-3 | Overlay viewfinder, senter (torch), getar/haptic saat QR terbaca. | P0 |
| SCN-4 | Pilih order bila ada lebih dari satu di stasiun tersebut. | P0 |
| SCN-5 | Layar status unlock live: *Membuka… → Pintu terbuka → Paket terdeteksi/terambil → Pintu terkunci → Selesai*. | P0 |
| SCN-6 | Semua penanganan error pada §6.3. | P0 |

### 7.6 Kurir
| ID | Kebutuhan | Prio |
|---|---|---|
| KUR-1 | Daftar tugas drop-off dikelompokkan per stasiun (jumlah paket, ukuran). | P0 |
| KUR-2 | Detail tugas: nomor resi, ukuran kompartemen, nomor loker, navigasi ke stasiun. | P0 |
| KUR-3 | Scan kiosk → kompartemen terbuka → konfirmasi paket ditaruh (sensor) → tutup. Bisa drop beberapa paket berurutan dalam satu sesi scan: buka pertama dengan kode kiosk memberi *ticket stasiun* 10 menit (terikat kurir + stasiun, tidak diperpanjang), sehingga pergantian kode kiosk tiap 30 detik tidak memutus sesi. | P0 |
| KUR-4 | Laporan masalah: kompartemen rusak / paket tidak muat → sistem realokasi kompartemen lain bila ada. | P1 |
| KUR-5 | Kirim posisi GPS saat bertugas untuk Live Tracking customer. | P1 |
| KUR-6 | Riwayat tugas selesai. | P1 |

### 7.7 Admin / Operator
| ID | Kebutuhan | Prio |
|---|---|---|
| ADM-1 | Ringkasan jaringan: total stasiun, okupansi, order aktif, anomali terbuka. | P0 |
| ADM-2 | Daftar/peta stasiun dengan status online, baterai (%), daya panel surya (W), suhu rata-rata. | P0 |
| ADM-3 | Grid kompartemen per stasiun dengan status warna & detail (order, durasi tersimpan, suhu, pintu). | P0 |
| ADM-4 | Remote unlock dan set maintenance (dicatat di audit log beserta alasan). | P0 |
| ADM-5 | Daftar anomali + resolve. | P0 |
| ADM-6 | CRUD stasiun & kompartemen, kelola akun kurir. | P1 (web) |
| ADM-7 | Analitik: utilisasi per jam/hari, prediksi okupansi (bahan model AI), estimasi CO₂ dihemat (±115 g/paket). | P1 |

### 7.8 Notifikasi
| ID | Kebutuhan | Prio |
|---|---|---|
| NTF-1 | Push notification (Expo Notifications) + daftar notifikasi in-app dikelompokkan per hari (Today/Yesterday). | P0 |
| NTF-2 | Jenis: paket in transit, siap diambil, sudah diambil, pembayaran sukses/gagal, reservasi kedaluwarsa, pengingat batas simpan, promo, anomali (admin). | P0 |
| NTF-3 | Pengaturan on/off per jenis. | P1 |

## 8. Web Locker Simulator

Aplikasi web yang meniru satu atau beberapa unit loker LOKTA (desain mengacu Lampiran 9: rangka dengan atap panel surya, kolom kompartemen berbagai ukuran, panel kiosk di kanan).

### 8.1 Fitur
| ID | Kebutuhan | Prio |
|---|---|---|
| SIM-1 | Pilih stasiun yang disimulasikan (dropdown); bisa membuka beberapa tab untuk beberapa stasiun. | P0 |
| SIM-2 | **Tampilan loker**: grid kompartemen sesuai konfigurasi (S/M/L), nomor, LED status (hijau = terbuka, biru = terisi, abu = kosong, merah = anomali/maintenance). | P0 |
| SIM-3 | **Panel kiosk**: QR stasiun dinamis (rotasi 30 detik) + kode manual 6 karakter, pesan status ("Silakan scan", "Loker #13 terbuka"), jam. | P0 |
| SIM-4 | **Electronic lock + servo**: saat unlock command diterima → animasi pintu terdorong terbuka, suara klik; status `door_state = open`. | P0 |
| SIM-5 | **Ultrasonic sensor**: tombol/drag-and-drop "Masukkan paket" / "Ambil paket" pada kompartemen yang terbuka → mengubah `has_parcel`. Opsi *auto mode* (otomatis setelah 2–3 detik) untuk demo cepat. | P0 |
| SIM-6 | **Tutup pintu**: klik pintu untuk menutup → kunci kembali → event dikirim ke server. | P0 |
| SIM-7 | **Thermal sensor**: suhu tiap kompartemen (default 27–31 °C, fluktuasi kecil); slider untuk mensimulasikan panas berlebih. | P1 |
| SIM-8 | **Panel surya & baterai**: indikator daya (W) & baterai (%) mengikuti siklus siang/malam (dapat dipercepat); slider manual. | P1 |
| SIM-9 | **Panel Demo/Anomali**: picu "pintu dibuka paksa", "sensor error", "loker offline", "baterai lemah", "pintu tidak ditutup". | P1 |
| SIM-10 | **Webcam scanner** untuk Mode 2 (Show QR) + input token manual. | P1 |
| SIM-11 | Log event real-time (konsol samping) untuk menjelaskan apa yang terjadi saat demo. | P0 |
| SIM-12 | Heartbeat ke server setiap 15 detik (status online). | P0 |

### 8.2 Mock E-commerce (di web yang sama)
| ID | Kebutuhan | Prio |
|---|---|---|
| ECO-1 | Halaman checkout generik (nama toko & produk dummy) dengan opsi pengiriman termasuk "LOKTA Station Pickup". **Tidak meniru merek/tampilan Shopee atau marketplace lain.** | P1 |
| ECO-2 | Pilih stasiun (dengan rekomendasi AI) → membuat order LOKTA atas akun customer (login/kaitkan email). | P1 |
| ECO-3 | Tombol "Simulasikan perjalanan paket" untuk memajukan status in transit (Seller → Sorting → Transit Hub → Stasiun). | P1 |

### 8.3 Admin Dashboard (web)
Versi web dari §7.7 dengan layar lebih luas, plus CRUD stasiun/kompartemen dan manajemen kurir.

## 9. AI Locker Advisor (v1 — aturan terbobot)

Skor tiap stasiun dalam radius (default 5 km) dari pengguna:

```
score = 0.45 × S_jarak + 0.35 × S_ketersediaan + 0.20 × S_keamanan        (0–100)

S_jarak         = max(0, 1 − jarak_km / radius_km)
S_ketersediaan  = kompartemen_tersedia_ukuran_diminta / total_ukuran_tsb
                  × (1 − prediksi_okupansi[jam, hari])      # dari histori, default 0.5
S_keamanan      = 1 − min(1, anomali_30_hari / 5) × (online ? 1 : 0)
```

- Bobot disimpan di tabel konfigurasi agar mudah diubah tanpa rilis app.
- Output: 3 stasiun teratas + label & alasan ("Terdekat, 5 loker kosong, tanpa insiden 30 hari").
- Stasiun offline atau tanpa kompartemen ukuran yang diminta tidak direkomendasikan (tetap tampil di peta).
- Dihitung di Edge Function `advisor` (atau RPC Postgres) agar konsisten di app & web.
- Fase berikutnya: ganti `prediksi_okupansi` dengan model ML yang dilatih dari `compartment_events`.

## 10. Model Data (Supabase / Postgres)

| Tabel | Kolom utama |
|---|---|
| `profiles` | id (= auth.users.id), full_name, phone, address, avatar_url, role, pin_hash, language |
| `stations` | id, name, type (mrt/krl/lrt/apartment/office/campus), address, lat, lng, is_online, battery_pct, solar_watt, last_heartbeat_at |
| `compartments` | id, station_id, number, size (S/M/L), status (available/reserved/occupied/maintenance), door_state (locked/open), has_parcel, temperature_c |
| `orders` | id, code, customer_id, courier_id, station_id, compartment_id, package_ref, source (app/ecommerce), shop_name, items (jsonb), size, pickup_window, status, price breakdown, paid_at, reserved_until, ready_at, picked_up_at |
| `order_events` | id, order_id, status, description, location, lat, lng, created_at (timeline tracking) |
| `payments` | id, order_id, method, amount, status, created_at |
| `wallets` / `wallet_transactions` | saldo LOKTA Credit, top up, pembayaran |
| `station_qr_nonces` | station_id, nonce, short_code, expires_at |
| `access_tokens` | order_id, token_hash, expires_at, used_at (Mode 2) |
| `unlock_commands` | id, compartment_id, order_id, actor_id, reason, status (pending/executed/failed), created_at |
| `compartment_events` | compartment_id, type (door_open/door_close/parcel_in/parcel_out/temp), payload, created_at |
| `anomalies` | id, station_id, compartment_id, type, severity, resolved_at, resolved_by |
| `notifications` | id, user_id, type, title, body, data, read_at |
| `push_tokens` | user_id, expo_push_token |
| `promos` | code, type, value, valid_until, quota |
| `advisor_config` | bobot & radius |
| `audit_logs` | actor_id, action, target, reason, created_at |

**Status order:** `pending_payment → awaiting_dropoff → in_transit → ready_for_pickup → picked_up → completed`, cabang: `expired`, `cancelled`, `overdue` (melewati batas simpan).

**Status kompartemen:** `available → reserved → occupied → available`, cabang `maintenance`.

## 11. Arsitektur & Teknologi

| Lapisan | Teknologi |
|---|---|
| Mobile | React Native + **Expo** (TypeScript), Expo Router, `expo-camera` (scan QR), `react-native-maps`, `expo-location`, `expo-notifications`, `react-native-qrcode-svg`, TanStack Query, Zustand, `supabase-js` |
| Web | React + Vite (TypeScript), Tailwind CSS, Framer Motion (animasi pintu), `html5-qrcode` (webcam), Leaflet/MapLibre (peta admin) |
| Backend | Supabase: Auth, Postgres + RLS, Realtime (Postgres Changes & Broadcast), Edge Functions (Deno), pg_cron (rotasi nonce, kedaluwarsa reservasi, overdue) |
| Monorepo | `apps/mobile`, `apps/web`, `packages/shared` (tipe, konstanta status, kalkulasi tarif), `supabase/` (migrations, functions, seed) |

**Edge Functions (rencana):** `advisor`, `create-order`, `pay-order`, `unlock-request`, `device-event` (dipanggil simulator untuk door/parcel/sensor events), `admin-unlock`, `send-push`.

**Kontrak perangkat:** simulator berkomunikasi lewat kontrak yang sama dengan yang nantinya dipakai ESP32 (subscribe `unlock_commands` per stasiun, kirim `device-event` & heartbeat). Dengan begitu loker fisik dapat menggantikan simulator tanpa mengubah app.

## 12. Kebutuhan Non-Fungsional

| Area | Target |
|---|---|
| Latensi unlock | Scan → pintu terbuka di simulator ≤ 2 detik (p95) pada jaringan normal. |
| Realtime | Perubahan status order/kompartemen tampil di app ≤ 2 detik. |
| Keamanan | RLS di semua tabel; QR stasiun rotasi 30 dtk; token akses QR acak 24 byte disimpan sebagai hash, terikat stasiun & versi akses order (tidak hangus saat dipindai; berakhir saat masa simpan habis atau versi naik); PIN di-hash; aksi admin diaudit; tidak ada service key di app/web publik. |
| Ketersediaan | Simulator menampilkan "offline" bila heartbeat hilang > 45 dtk. |
| Aksesibilitas | Kontras teks AA, ukuran sentuh ≥ 44 pt, label untuk screen reader. |
| Bahasa | Bahasa Indonesia (default) & Inggris. |
| Platform | Android 10+ & iOS 15+ (via Expo); web: Chrome/Edge terbaru. |
| Privasi | Lokasi hanya dipakai saat app aktif; data pribadi tidak ditampilkan di layar kiosk. |

## 13. Desain UI

- Mengacu **Lampiran 8 — Design Mockup**: warna utama biru tua (navy ±`#0A3D7A`), header biru, kartu biru muda, tombol rounded penuh, bottom nav 5 item (Home, Maps, **Scan** di tengah menonjol, Orders, Profile).
- Layar yang sudah ada desainnya: Login, Daftar, Maps, Check Lockers, Send Package, Kode Akses QR, My Orders, Order Detail, Live Tracking, Payment (+ PIN & Payment Status), Notification, Profile, contoh integrasi checkout.
- **Perlu didesain**: Home Dashboard, layar kamera Scan & status unlock, seluruh mode Kurir, seluruh mode Admin, Web Simulator, Mock E-commerce.
- Catatan konsistensi: mockup masih memakai nama **"Raildrop Credit"** / **"Raildrop Station Pickup"** → diganti **"LOKTA Credit"** / **"LOKTA Station Pickup"**.

## 14. Data Seed (untuk demo)

- 6–10 stasiun Jabodetabek (mis. MRT Fatmawati, MRT Cipete Raya, MRT Haji Nawi, Stasiun KRL Serpong, apartemen, kampus UPN Veteran Jakarta) dengan koordinat nyata.
- Tiap stasiun 12–20 kompartemen campuran S/M/L.
- Akun demo: 1 customer, 1 kurir, 1 admin (kredensial disimpan di file seed, bukan di dokumen ini).
- Beberapa order di berbagai status + histori penggunaan 30 hari agar AI Advisor & analitik terisi.

## 15. Metrik Keberhasilan

Mengacu indikator *decision gate* di proposal:

| Metrik | Definisi | Target pilot (usulan) |
|---|---|---|
| Utilisasi unit | rata-rata kompartemen terisi / total per hari | ≥ 40% |
| Uptime sistem | waktu stasiun online / total waktu | ≥ 99% |
| Tingkat kegagalan akses | unlock gagal / total percobaan unlock | ≤ 2% |
| Waktu ambil | median scan → pintu terkunci kembali | ≤ 30 detik |
| Kepuasan pengguna | rating pasca-ambil (1–5) | ≥ 4,3 |
| Adopsi rekomendasi AI | order yang memilih stasiun peringkat #1 | ≥ 50% |

## 16. Rencana Rilis

| Milestone | Isi | Estimasi |
|---|---|---|
| **M0 — Fondasi** | Monorepo, Supabase schema + RLS + seed, Auth & role routing, design system. | 1 minggu |
| **M1 — Customer core** | Home, Maps, AI Advisor v1, Check Lockers, Send Package, Payment simulasi, My Orders, Order Detail, QR. | 2 minggu |
| **M2 — Simulator + Scan** | Web simulator (kiosk QR, kompartemen, lock/servo/ultrasonic), Scan kamera di app, unlock end-to-end, notifikasi push. | 1,5 minggu |
| **M3 — Kurir & Admin** | Mode kurir (tugas, drop-off), mode admin mobile + web dashboard, anomali. | 1,5 minggu |
| **M4 — Polish & demo** | Live tracking, mock e-commerce, sensor suhu/energi, analitik CO₂, uji end-to-end, skrip demo. | 1 minggu |

## 17. Risiko & Mitigasi

| Risiko | Mitigasi |
|---|---|
| Koneksi internet saat demo buruk | Supabase lokal (CLI) sebagai cadangan; auto-mode di simulator. |
| Izin kamera/lokasi ditolak | Fallback kode manual & lokasi default. |
| Scope terlalu besar untuk tenggat lomba | Prioritas P0 saja untuk demo; P1 bila waktu ada. |
| Kemiripan dengan merek e-commerce | Mock e-commerce generik, tanpa logo/brand pihak ketiga. |
| QR disalahgunakan (difoto/di-forward) | Nonce rotasi + token sekali pakai + validasi kepemilikan order. |

## 18. Pertanyaan Terbuka

1. ~~Mode 1 atau Mode 2?~~ **Terjawab:** Mode 2 untuk customer, Mode 1 untuk kurir (§6.3); akses diblokir saat overdue sampai biaya dibayar (§6.3a).
2. Tarif final per ukuran (S/M/L) dan batas waktu simpan gratis berapa jam?
3. Apakah admin cukup di web, atau tetap perlu mode admin di app mobile?
4. Tenggat demo/penjurian kapan? (menentukan cut P0/P1)
5. Apakah kurir terikat satu ekspedisi tertentu, dan apakah perlu daftar mitra ekspedisi di data?
6. Apakah akan ada desain Figma untuk layar yang belum ada (Home, Scan, Kurir, Admin, Simulator), atau UI dibuat langsung mengikuti gaya mockup?
