# LOKTA — Supabase (lokal)

Butuh Docker Desktop yang sedang berjalan.

```powershell
pnpm db:start   # start stack lokal (API http://127.0.0.1:54321, Studio http://127.0.0.1:54323)
pnpm db:reset   # terapkan ulang migrations + seed.sql
pnpm db:test    # jalankan pgTAP tests di supabase/tests/database
pnpm db:types   # generate packages/shared/src/database.types.ts
```

## Akun demo (hanya lokal)

Password demo mengikuti role: `customer123`, `courier123`, `admin123`, `device123` (semua akun `device-N`).

| Role | Email | Catatan |
|---|---|---|
| Customer | `customer@lokta.test` | Saldo LOKTA Credit Rp150.000, PIN `123456` |
| Kurir | `courier@lokta.test` | |
| Admin | `admin@lokta.test` | |
| Device (simulator) | `device-1@lokta.test` … `device-8@lokta.test` | Satu akun per stasiun (urutan seed) |

Promo: `LOKTA20` (diskon 20%).

> Catatan klien: `profiles` dan `stations` punya kolom rahasia (`pin_hash`, nonce QR) yang tidak di-grant, jadi `select("*")` akan gagal `42501` — selalu sebutkan kolom secara eksplisit. 

## PIN LOKTA Credit

1. `verify_pin(p_pin)` **tidak melempar error** untuk PIN salah; hasilnya `{ok:true, ticket, expires_at}` atau `{ok:false, error:'invalid_pin', attempts_left}` / `{ok:false, error:'pin_locked', locked_until}` / `{ok:false, error:'pin_not_set'}`. Lima kali salah → terkunci 15 menit.
2. Tiket berlaku 2 menit dan sekali pakai: `pay_order(order, 'lokta_credit', ticket)`, `pay_overdue(order, 'lokta_credit', ticket)`, `set_pin(pin_baru, ticket)` (tiket wajib bila PIN sudah ada).

## Alur RPC

| Peran | RPC |
|---|---|
| Customer | `quote_price`, `create_order`, `cancel_order`, `verify_pin`, `set_pin`, `pay_order`, `topup_wallet`, `station_availability`, `order_access_state`, `issue_access_token` (QR Mode 2), `pay_overdue`, `request_unlock` (Mode 1 cadangan), `order_tracking(order)` (rute, posisi kurir bila `in_transit` dan ≤ 10 menit, suhu loker saat paket tersimpan), toko contoh: `ecommerce_checkout(station, size, shop, items, ref)` (order `ecommerce` langsung lunas, tanpa LOKTA Credit) dan `ecommerce_advance(order)` (Penjual → Pusat Sortir → Transit Hub → Menuju stasiun, satu titik per panggilan) |
| Kurir | `courier_update_location(lat, lng, accuracy)` (satu posisi terbaru per kurir, tanpa riwayat), `courier_pickup` (ambil dari penjual → `in_transit`), `request_unlock(station, code, order, ticket)` (Mode 1; buka pertama dengan kode kiosk yang masih berlaku mengembalikan `ticket` stasiun 10 menit, dan buka berikutnya di stasiun itu boleh memakai ticket ini walau kode sudah berganti; ticket tidak diperpanjang saat dipakai, hanya hash yang disimpan di `station_tickets`), `courier_report_problem(order, 'compartment_broken'|'parcel_too_big')` → `{status:'moved', compartment_number, size}` atau `{status:'no_replacement'}` |
| Admin | Baca: `admin_network_summary`, `admin_stations`, `admin_station_compartments(station)`, `admin_anomalies(open_only, station)`, `admin_daily_stats(days 1..31)`. Aksi (semua tercatat di `audit_logs` dengan alasan): `admin_unlock(compartment, reason)`, `admin_set_maintenance(compartment, on, reason)`, `admin_resolve_anomaly(anomaly, note)`. Anomali `high` baru memberi notifikasi `anomaly` ke semua admin. Kelola: `admin_upsert_station(id|null, name, type, address, lat, lng)`, `admin_add_compartments(station, size, count 1..20)` → nomor pertama (melanjutkan nomor tertinggi), `admin_create_account(email, password ≥8, name, phone, courier|device, station)` (akun dibuat di server, tanpa service key), `admin_set_account_active(user, active)` (`banned_until`), `admin_accounts(role)`. |
| Device | `device_rotate_nonce`, `device_heartbeat`, `device_report`, `device_redeem_token` (pindai QR customer) |
| Cron | `expire_reservations` (tiap menit), `mark_offline_stations` (tiap menit), `mark_overdue_orders` (tiap 10 menit) |

Error bisnis dikirim sebagai `P0001` dengan pesan berupa kode, mis. `no_compartment_available`, `qr_expired`, `no_eligible_order`, `invalid_pin_ticket`, `insufficient_balance`, `reservation_expired`, `forbidden`, dan untuk akses: `overdue_fee_unpaid`, `access_revoked`, `wrong_station`, `invalid_token`, `already_picked_up`, `not_ready`, `nothing_due`, dan untuk kurir: `order_taken`, `invalid_kind`, `door_open` (lapor masalah saat pintu terbuka atau paket di dalam), `compartment_unavailable` (loker dalam maintenance), dan untuk admin: `reason_required`, `compartment_in_use`, `invalid_status`, `already_resolved`, `not_found`, `invalid_range`, `invalid_station`, `invalid_role`, `invalid_email`, `weak_password`, `email_taken`, `station_has_device`, dan untuk tracking & toko: `invalid_location`, `invalid_items`, `journey_complete`.
