# LOKTA — Supabase (lokal)

Butuh Docker Desktop yang sedang berjalan.

```powershell
pnpm db:start   # start stack lokal (API http://127.0.0.1:54321, Studio http://127.0.0.1:54323)
pnpm db:reset   # terapkan ulang migrations + seed.sql
pnpm db:test    # jalankan pgTAP tests di supabase/tests/database
pnpm db:types   # generate packages/shared/src/database.types.ts
```

## Akun demo (hanya lokal)

Semua akun memakai password `lokta-demo-123`.

| Role | Email | Catatan |
|---|---|---|
| Customer | `customer@lokta.test` | Saldo LOKTA Credit Rp150.000, PIN `123456` |
| Kurir | `courier@lokta.test` | |
| Admin | `admin@lokta.test` | |
| Device (simulator) | `device-1@lokta.test` … `device-8@lokta.test` | Satu akun per stasiun (urutan seed) |

Promo: `LOKTA20` (diskon 20%).

> Catatan klien: `profiles` dan `stations` punya kolom rahasia (`pin_hash`, nonce QR) yang tidak di-grant, jadi `select("*")` akan gagal `42501` — selalu sebutkan kolom secara eksplisit. Mengubah PIN yang sudah ada wajib menyertakan PIN lama: `set_pin(p_pin, p_old_pin)`.

## Alur RPC

| Peran | RPC |
|---|---|
| Customer | `quote_price`, `create_order`, `set_pin`, `pay_order`, `topup_wallet`, `request_unlock`, `station_availability` |
| Kurir | `request_unlock` |
| Admin | `admin_unlock` |
| Device | `device_rotate_nonce`, `device_heartbeat`, `device_report` |
| Cron | `expire_reservations` (tiap menit), `mark_offline_stations` (tiap menit), `mark_overdue_orders` (tiap 10 menit) |

Error bisnis dikirim sebagai `P0001` dengan pesan berupa kode, mis. `no_compartment_available`, `qr_expired`, `no_eligible_order`, `invalid_pin`, `insufficient_balance`, `reservation_expired`, `forbidden`.
