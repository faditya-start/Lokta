# LOKTA Plan 3a — Akses Mode 2, Blokir Overdue & Kunci PIN

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Backend dan simulator mendukung alur customer **Mode 2**: QR akses di HP dipindai kiosk. QR lama otomatis tidak berlaku saat paket melewati masa simpan, sampai biaya tambahan dibayar dan QR baru diterbitkan. Percobaan PIN salah dibatasi. Semua bisa dites dan didemokan tanpa app mobile; app-nya ada di Plan 3b.

**Architecture:** Server menghitung "jendela akses" setiap order secara langsung: `ready_at + masa simpan gratis`, diperpanjang oleh pembayaran overdue. Token Mode 2 disimpan sebagai hash bersama `access_version` order. Kiosk menukar token lewat RPC device. Penukaran ditolak bila stasiunnya salah, versinya lama, atau jendela aksesnya sudah lewat. Pengecekan dilakukan langsung, tidak menunggu cron. PIN diverifikasi lewat RPC yang **tidak melempar error**, sehingga hitungan percobaan salah tersimpan. Hasilnya berupa *tiket* sekali pakai yang dipakai fungsi pembayaran. Di simulator, panel kiosk mendapat pemindai (webcam + input manual) yang memanggil RPC penukaran dan menampilkan alasan penolakan.

**Tech Stack:** Postgres/Supabase (migration + pgTAP), `@lokta/shared` (Vitest), `apps/web` (React, Vitest, `@zxing/browser` untuk webcam).

**Spec:** [`prd.md`](../../../prd.md) §6.3 (Mode 2 untuk customer, Mode 1 untuk kurir), §6.3a (overdue), §7.1 AUTH-5, §8.1 SIM-10 · Roadmap: [`2026-11-26-lokta-roadmap.md`](2026-11-26-lokta-roadmap.md) · Backend sebelumnya: `supabase/README.md`

## Global Constraints

- Masa simpan gratis `app_config.free_storage_hours` (24 jam). Biaya overdue `overdue_fee` (Rp2.000) per blok `overdue_block_hours` (12 jam) yang sudah berjalan atau sedang berjalan. Selalu dibaca dari `app_config`, tidak di-hardcode.
- **Jendela akses** order = `greatest(ready_at + free_storage_hours, overdue_paid_until)`. Di luar jendela, semua akses customer (Mode 2 dan Mode 1) ditolak `overdue_fee_unpaid`. Pengecekan dilakukan **langsung saat permintaan**, tidak bergantung pada cron `mark_overdue_orders`.
- Token Mode 2: format QR `LOKTA:A:<token>` (`encodeAccessQr`). Token acak 24 byte base64url berawalan `lk_`, disimpan sebagai `sha256` hex. Token **berlaku sampai jendela akses berakhir** dan dicabut lewat `access_version` (ruling terhadap PRD "5 menit", lihat Task 2). Token tidak hangus setelah dipindai; order yang selesai menghentikan semuanya.
- Membayar overdue menaikkan `orders.access_version`, sehingga **semua QR lama mati** (`access_revoked`), lalu app meminta QR baru.
- PIN: maksimal **5** percobaan salah, lalu terkunci **15 menit**. Tiket PIN berlaku **2 menit** dan sekali pakai.
- Kode error bisnis (P0001) yang baru: `overdue_fee_unpaid`, `access_revoked`, `wrong_station`, `invalid_token`, `already_picked_up`, `not_ready`, `nothing_due`, `invalid_pin_ticket`. Kode lama tetap berlaku.
- Kurir tetap memakai Mode 1 (`request_unlock`), dan perilakunya tidak boleh berubah.
- Teks kiosk Bahasa Indonesia dari `@lokta/shared` `accessErrorCopy` (Task 5), dipakai bersama app mobile nanti.
- Setiap task diakhiri commit Conventional Commits dengan trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **QR yang disimpan dipakai setelah overdue, sebelum cron sempat menandai** — penukaran harus tetap ditolak `overdue_fee_unpaid` (cek langsung). → Task 2 test "saved QR rejected once the window passes, even before the cron".
2. **QR lama setelah overdue dibayar** — ditolak `access_revoked`; QR baru berfungsi. → Task 4.
3. **QR dipindai di stasiun lain** — `wrong_station`, tidak ada unlock command. → Task 2.
4. **Tebak PIN berulang** — hitungan salah bertahan antar panggilan; setelah 5 kali terkunci 15 menit, PIN benar pun ditolak. → Task 3.
5. **Webcam membaca QR yang sama berkali-kali per detik** — hanya satu penukaran per token per 5 detik, tidak membanjiri unlock command. → Task 7.

---

## File Structure

```
supabase/migrations/
  20261127000001_overdue_window.sql      # access_version, overdue_paid_until, jendela akses, order_access_state, request_unlock & cron
  20261127000002_access_tokens.sql       # issue_access_token, device_redeem_token
  20261127000003_pin_tickets.sql         # verify_pin, tiket, pay_order/set_pin pakai tiket
  20261127000004_overdue_payment.sql     # pay_overdue, cancel_order, payments.kind
supabase/tests/database/
  06_overdue.test.sql  07_access_tokens.test.sql  08_pin.test.sql  09_overdue_payment.test.sql
  03_orders.test.sql, 04_unlock.test.sql   # disesuaikan (PIN tiket, overdue diblokir)
packages/shared/src/access.ts (+ test)   # kode error akses + teks kiosk/app
apps/web/src/
  device/{types,supabaseApi,fakeApi}.ts  # redeemToken
  simulator/engine.ts                    # pesan kiosk 'rejected'
  components/KioskScanner.tsx (+ test)   # webcam + input manual
  components/{KioskPanel,SimulatorScreen}.tsx
```

---

### Task 1: Jendela akses & blokir overdue (Mode 1)

**Files:**
- Create: `supabase/migrations/20261127000001_overdue_window.sql`
- Test: `supabase/tests/database/06_overdue.test.sql`
- Modify: `supabase/tests/database/04_unlock.test.sql` (kasus "overdue order can still be picked up" → sekarang ditolak)

**Interfaces:**
- Produces:
  - Kolom `orders.access_version int not null default 1`, `orders.overdue_paid_until timestamptz null`.
  - `public.access_window_end(o public.orders) returns timestamptz` (stable) — `null` bila `ready_at` null.
  - `public.overdue_due(o public.orders) returns jsonb` (stable) → `{"window_end": ts, "overdue": bool, "blocks_due": int, "amount_due": int}`. `blocks_due = ceil((now - window_end) / block)` bila `now > window_end`, selain itu 0.
  - RPC `order_access_state(p_order uuid) returns jsonb` (pemilik saja, `forbidden`) → `overdue_due` + `"status"` + `"access_version"`.
  - `mark_overdue_orders()` memakai `now() > access_window_end(o)`.
  - `request_unlock` jalur customer: setelah order terpilih (satu kandidat atau `p_order`), bila `overdue_due(o).overdue` → `raise 'overdue_fee_unpaid'`. Daftar `choose_order` tetap menampilkan order overdue.

- [ ] **Step 1: Write the failing test** — `06_overdue.test.sql` (fixture: stasiun + 3 kompartemen, customer A dengan order `ready_for_pickup` di ready_at berbeda):
```sql
-- ready 23 h ago → still free
select is((public.order_access_state(<o23>) ->> 'overdue')::boolean, false, 'within free storage');
-- ready 25 h ago → 1 h past → 1 block
select is((public.order_access_state(<o25>) ->> 'blocks_due')::int, 1, 'one block due');
select is((public.order_access_state(<o25>) ->> 'amount_due')::int, 2000, 'Rp2.000 due');
-- ready 37 h ago → 13 h past → 2 blocks
select is((public.order_access_state(<o37>) ->> 'amount_due')::int, 4000, 'two blocks due');
-- paid until 1 h from now → not overdue even though ready 37 h ago
--   (as postgres: update overdue_paid_until = now() + 1 h on o37b)
select is((public.order_access_state(<o37b>) ->> 'overdue')::boolean, false, 'paid window extends access');
-- Mode 1 blocked live, before the cron ran (status still ready_for_pickup)
select throws_ok(<request_unlock(station, nonce, o25)>, 'P0001', 'overdue_fee_unpaid', 'Mode 1 pickup blocked while overdue');
select lives_ok(<request_unlock(station, nonce, o23)>, 'free order still opens');
select throws_ok(<order_access_state(o25) as customer B>, 'P0001', 'forbidden', 'only the owner sees access state');
select is(public.mark_overdue_orders(), 2, 'cron marks o25 and o37, not the paid one');
```
Di `04_unlock.test.sql`, ganti assertion `'overdue order can still be picked up'` menjadi `throws_ok(..., 'P0001', 'overdue_fee_unpaid', 'overdue order is blocked until the fee is paid')`.

- [ ] **Step 2: Run** — `pnpm db:test` · Expected: FAIL (`function public.order_access_state(uuid) does not exist`).
- [ ] **Step 3: Implement** migration. `request_unlock` di-`create or replace` dari versi `20261126000007_review_fixes.sql` dengan tambahan cek overdue setelah lock baris order (hanya `v_role = 'customer'`).
- [ ] **Step 4: Run** — `pnpm db:reset && pnpm db:test` · Expected: `All tests successful.`
- [ ] **Step 5: Commit** — `feat(db): compute live access window and block overdue pickups`

---

### Task 2: Token akses Mode 2 — terbit & tukar

**Files:**
- Create: `supabase/migrations/20261127000002_access_tokens.sql`
- Test: `supabase/tests/database/07_access_tokens.test.sql`
- Modify: `prd.md` §6.3 Mode 2 langkah 1 (masa berlaku token)

**Interfaces:**
- Consumes: `access_window_end`, `overdue_due` (Task 1).
- Produces:
  - `access_tokens` + kolom `access_version int not null default 1`, `created_at timestamptz not null default now()`; `unique (token_hash)`.
  - `issue_access_token(p_order uuid) returns jsonb` → `{"token": "lk_…", "qr": "LOKTA:A:lk_…", "expires_at": ts, "access_version": int}`. Hanya pemilik (`forbidden`), status harus `ready_for_pickup|overdue` (selain itu `not_ready`), dan tidak sedang overdue (`overdue_fee_unpaid`). `expires_at = access_window_end(o)`.
  - `device_redeem_token(p_token text) returns jsonb` (role device): urutan cek dan kodenya:
    1. hash tidak ditemukan → `invalid_token`
    2. `o.station_id <> current_station()` → `wrong_station`
    3. status `picked_up|completed` → `already_picked_up`
    4. status bukan `ready_for_pickup|overdue` → `not_ready`
    5. `t.access_version <> o.access_version` → `access_revoked`
    6. `overdue_due(o).overdue` → `overdue_fee_unpaid`

    Bila lolos, insert `unlock_commands(purpose='pickup', actor_id=o.customer_id)`, set `access_tokens.used_at = now()`, dan kembalikan `{"status":"unlocking","command_id","order_id","compartment_number"}`.
  - PRD §6.3 Mode 2 langkah 1 diubah menjadi: "token acak, disimpan server sebagai hash, **berlaku sampai masa simpan (gratis atau yang sudah dibayar) berakhir**, dicabut otomatis saat versi akses naik".

- [ ] **Step 1: Write the failing test** — `07_access_tokens.test.sql` (fixture: stasiun X & Y, device X & Y, customer A & B; order A `ready_for_pickup` di X ready 1 jam lalu; order A2 `awaiting_dropoff`):
```sql
-- as A
insert into vals select 'tok', public.issue_access_token(<oA>) ->> 'token';
select ok((select v from vals where name='tok') ~ '^lk_[A-Za-z0-9_-]{32}$', 'token is lk_ + 32 base64url chars');
select ok((public.issue_access_token(<oA>) ->> 'qr') like 'LOKTA:A:lk_%', 'QR payload uses the shared format');
select throws_ok(<issue_access_token(oA2)>, 'P0001', 'not_ready', 'no QR before the parcel is in the locker');
-- as B
select throws_ok(<issue_access_token(oA)>, 'P0001', 'forbidden', 'only the owner gets a QR');
-- as device Y
select throws_ok(<device_redeem_token(tok)>, 'P0001', 'wrong_station', 'wrong station rejected');
-- as device X
select throws_ok($$ select public.device_redeem_token('lk_nope') $$, 'P0001', 'invalid_token', 'unknown token rejected');
select is(public.device_redeem_token(<tok>) ->> 'status', 'unlocking', 'right station opens');
select is((select purpose from unlock_commands order by created_at desc limit 1), 'pickup', 'pickup command created');
-- saved QR rejected once the window passes, even before the cron
--   (as postgres: ready_at = now() - 25 h, status stays ready_for_pickup)
select throws_ok(<device_redeem_token(tok)>, 'P0001', 'overdue_fee_unpaid', 'saved QR rejected once the window passes, even before the cron');
--   (as postgres: version bump)
select throws_ok(<device_redeem_token(tok)>, 'P0001', 'access_revoked', 'old version rejected');
--   (as postgres: status completed)
select throws_ok(<device_redeem_token(tok)>, 'P0001', 'already_picked_up', 'completed order rejected');
-- non-device
select throws_ok(<device_redeem_token(tok) as customer A>, 'P0001', 'forbidden', 'only devices redeem');
```
Catatan urutan: tiap penolakan disiapkan dengan memulihkan kondisi sebelumnya sebagai `postgres`, sehingga setiap assertion menguji satu sebab saja. Contohnya, kembalikan `ready_at` sebelum menguji versi.

- [ ] **Step 2: Run** — Expected: FAIL (`issue_access_token` tidak ada).
- [ ] **Step 3: Implement** migration (base64url: `translate(encode(gen_random_bytes(24),'base64'), '+/=', '-_')`, lalu buang `=`; hash `encode(digest(token,'sha256'),'hex')` dari `extensions`). Lakukan juga perubahan PRD.
- [ ] **Step 4: Run** — `pnpm db:reset && pnpm db:test` · Expected: PASS.
- [ ] **Step 5: Commit** — `feat(db): issue and redeem Mode 2 access tokens`

---

### Task 3: Verifikasi PIN dengan kunci & tiket

**Files:**
- Create: `supabase/migrations/20261127000003_pin_tickets.sql`
- Test: `supabase/tests/database/08_pin.test.sql`
- Modify: `supabase/tests/database/03_orders.test.sql` (pembayaran kredit & ganti PIN memakai tiket)

**Interfaces:**
- Produces:
  - Kolom `profiles.pin_failed_attempts int not null default 0`, `profiles.pin_locked_until timestamptz` (tidak di-grant ke `authenticated`).
  - Tabel `pin_tickets(id uuid pk, user_id uuid, ticket_hash text unique, expires_at timestamptz, used_at timestamptz)`, RLS aktif tanpa policy.
  - `verify_pin(p_pin text) returns jsonb` — **tidak melempar error untuk PIN salah**:
    - `{"ok":true,"ticket":"<32 hex>","expires_at":ts}`
    - `{"ok":false,"error":"invalid_pin","attempts_left":n}`
    - `{"ok":false,"error":"pin_locked","locked_until":ts}`
    - `{"ok":false,"error":"pin_not_set"}`

    Percobaan salah ke-5 mengunci 15 menit dan me-reset hitungan. PIN benar me-reset hitungan.
  - `_consume_pin_ticket(p_ticket text) returns void` (internal, tidak di-grant): tiket milik `auth.uid()`, belum dipakai, belum kedaluwarsa → tandai dipakai; selain itu `raise 'invalid_pin_ticket'`.
  - `pay_order(p_order uuid, p_method payment_method, p_pin_ticket text default null)`: **drop** signature lama `(uuid, payment_method, text p_pin)` lalu buat ulang. `lokta_credit` mewajibkan tiket. Kode `invalid_pin` dan `pin_not_set` tidak lagi dilempar oleh `pay_order`.
  - `set_pin(p_pin text, p_pin_ticket text default null)` — drop `(text, text p_old_pin)`. Bila PIN sudah ada, tiket wajib (`invalid_pin_ticket`).
  - `supabase/README.md`: alur PIN baru `verify_pin` → tiket → `pay_order` / `pay_overdue` / `set_pin`.

- [ ] **Step 1: Write the failing test** — `08_pin.test.sql`:
```sql
-- A has PIN 123456 (set as postgres via crypt)
select is(public.verify_pin('000000') ->> 'attempts_left', '4', 'first wrong attempt counted');
select is(public.verify_pin('000000') ->> 'attempts_left', '3', 'count persists across calls');
-- three more wrong
select is(public.verify_pin('000000') ->> 'error', 'pin_locked', 'fifth wrong attempt locks');
select is(public.verify_pin('123456') ->> 'error', 'pin_locked', 'even the right PIN is refused while locked');
--   (as postgres: pin_locked_until = now() - 1 s)
select is((public.verify_pin('123456') ->> 'ok')::boolean, true, 'unlocks after 15 min and returns a ticket');
insert into vals select 't', public.verify_pin('123456') ->> 'ticket';
select lives_ok(<pay_order(o, 'lokta_credit', t)>, 'ticket pays');
select throws_ok(<pay_order(o2, 'lokta_credit', t)>, 'P0001', 'invalid_pin_ticket', 'ticket is single-use');
select throws_ok(<pay_order(o2, 'lokta_credit', null)>, 'P0001', 'invalid_pin_ticket', 'credit needs a ticket');
--   (as postgres: expire a fresh ticket)
select throws_ok(<pay_order(o2, 'lokta_credit', expired)>, 'P0001', 'invalid_pin_ticket', 'expired ticket rejected');
select throws_ok(<pay_order(o2, 'lokta_credit', B's ticket)>, 'P0001', 'invalid_pin_ticket', 'another user''s ticket rejected');
select throws_ok($$ select public.set_pin('111111') $$, 'P0001', 'invalid_pin_ticket', 'changing PIN needs a ticket');
select is(public.verify_pin('999999') ->> 'error', 'pin_not_set', 'user without PIN told so');  -- as B before set
```
Ubah `03_orders.test.sql`: setiap `pay_order(..., 'lokta_credit', '<pin>')` memakai `(public.verify_pin('<pin>') ->> 'ticket')`; kasus `'wrong PIN rejected'` menjadi `is(verify_pin('000000') ->> 'error', 'invalid_pin', …)` + saldo tidak berubah; kasus ganti PIN memakai tiket.

- [ ] **Step 2: Run** — Expected: FAIL (`verify_pin` tidak ada).
- [ ] **Step 3: Implement** migration + README.
- [ ] **Step 4: Run** — `pnpm db:reset && pnpm db:test` · Expected: PASS.
- [ ] **Step 5: Commit** — `feat(db): lock PIN after repeated failures and pay with single-use tickets`

---

### Task 4: Bayar overdue & batalkan order

**Files:**
- Create: `supabase/migrations/20261127000004_overdue_payment.sql`
- Test: `supabase/tests/database/09_overdue_payment.test.sql`

**Interfaces:**
- Consumes: `overdue_due` (T1), token (T2), `_consume_pin_ticket` (T3).
- Produces:
  - `payments.kind text not null default 'order' check (kind in ('order','overdue'))`.
  - `pay_overdue(p_order uuid, p_method payment_method, p_pin_ticket text default null) returns jsonb` → `{"amount":int,"window_end":ts,"access_version":int}`. Hanya pemilik; status harus `ready_for_pickup|overdue` (`invalid_status`); `amount_due = 0` → `nothing_due`. Bayar dengan `lokta_credit` (tiket + saldo, `insufficient_balance`) atau metode simulasi. Setelah bayar:
    - `overdue_paid_until = window_end_lama + blocks_due × block`
    - `status = 'ready_for_pickup'`
    - `access_version += 1`
    - `payments(kind='overdue')` dan `wallet_transactions(kind='payment')`
    - event *"Biaya penyimpanan tambahan dibayar"*
    - notifikasi `type='overdue_paid'`, title `"QR baru tersedia"`, body `"Buka aplikasi untuk menampilkan QR baru order <code>"`
  - `cancel_order(p_order uuid) returns public.orders` — pemilik; hanya `pending_payment` → `cancelled`, kompartemen `available`, event. Selain itu `invalid_status`.

- [ ] **Step 1: Write the failing test** — `09_overdue_payment.test.sql` (order A ready 25 jam lalu, saldo 10.000, token lama sudah diterbitkan saat belum overdue — siapkan sebagai postgres dengan ready_at 1 jam lalu, terbitkan token, lalu mundurkan ready_at):
```sql
select is((public.pay_overdue(<o>, 'lokta_credit', <ticket>) ->> 'amount')::int, 2000, 'one block charged');
select is((select balance from wallets where user_id = <A>), 8000, 'balance debited');
select is((select status from orders where id = <o>), 'ready_for_pickup'::order_status, 'back to ready');
select is((select access_version from orders where id = <o>), 2, 'version bumped');
select ok((select overdue_paid_until from orders where id = <o>) = (select ready_at + interval '36 hours' from orders where id = <o>), 'paid through the end of the current block');
select throws_ok(<pay_overdue(o, 'dana')>, 'P0001', 'nothing_due', 'cannot pay twice for the same block');
-- device X
select throws_ok(<device_redeem_token(old token)>, 'P0001', 'access_revoked', 'old QR dead after paying');
-- as A
insert into vals select 'new', public.issue_access_token(<o>) ->> 'token';
-- device X
select is(public.device_redeem_token(<new>) ->> 'status', 'unlocking', 'new QR opens the locker');
select is((select count(*)::int from notifications where user_id = <A> and type = 'overdue_paid'), 1, 'customer told a new QR is ready');
-- cancel
select is((public.cancel_order(<pending>)).status, 'cancelled'::order_status, 'pending order cancelled');
select is((select status from compartments where id = <pending comp>), 'available'::compartment_status, 'compartment released');
select throws_ok(<cancel_order(o)>, 'P0001', 'invalid_status', 'cannot cancel a ready order');
```
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — `pnpm db:reset && pnpm db:test && pnpm db:types` · Expected: PASS; `database.types.ts` berisi `issue_access_token`, `device_redeem_token`, `verify_pin`, `pay_overdue`, `cancel_order`, `order_access_state`.
- [ ] **Step 5: Commit** — `feat(db): pay overdue storage, revoke old QR codes and cancel unpaid orders`

---

### Task 5: Kode error akses & teks bersama di `@lokta/shared`

**Files:**
- Create: `packages/shared/src/access.ts`, `packages/shared/src/access.test.ts`
- Modify: `packages/shared/src/index.ts`

**Interfaces:**
- Produces:
  - `ACCESS_ERROR_CODES = ['overdue_fee_unpaid','access_revoked','wrong_station','invalid_token','already_picked_up','not_ready'] as const`, `type AccessErrorCode`.
  - `isAccessErrorCode(x: string): x is AccessErrorCode`.
  - `accessErrorCopy: Record<AccessErrorCode, { title: string; hint: string }>`, teks persis:

| Kode | title | hint |
|---|---|---|
| `overdue_fee_unpaid` | Biaya penyimpanan tambahan belum dibayar | Bayar di aplikasi LOKTA untuk mendapatkan QR baru |
| `access_revoked` | QR ini sudah tidak berlaku | Tampilkan QR terbaru dari aplikasi LOKTA |
| `wrong_station` | Paket ini tidak berada di stasiun ini | Cek lokasi loker di detail order |
| `invalid_token` | QR tidak dikenali | Gunakan QR akses dari aplikasi LOKTA |
| `already_picked_up` | Paket sudah diambil | — |
| `not_ready` | Paket belum masuk loker | Tunggu notifikasi paket siap diambil |

- [ ] **Step 1: Write the failing test** — setiap kode punya title non-kosong; `isAccessErrorCode('access_revoked') === true`, `isAccessErrorCode('forbidden') === false`; `accessErrorCopy.overdue_fee_unpaid.title` sama persis dengan tabel.
- [ ] **Step 2: Run** — `pnpm --filter @lokta/shared test` · Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(shared): add access error codes and kiosk copy`

---

### Task 6: Simulator — `redeemToken` dan pesan penolakan di kiosk

**Files:**
- Modify: `apps/web/src/device/types.ts`, `supabaseApi.ts`, `fakeApi.ts`, `apps/web/src/simulator/engine.ts`, `apps/web/src/components/KioskPanel.tsx`
- Test: `apps/web/src/simulator/engine.test.ts`, `apps/web/src/components/KioskPanel.test.tsx`, `apps/web/src/device/supabaseApi.integration.test.ts`

**Interfaces:**
- Consumes: `AccessErrorCode`, `isAccessErrorCode`, `accessErrorCopy` (T5); RPC `device_redeem_token` (T2).
- Produces:
  - `type RedeemResult = { ok: true; orderId: string; compartmentNumber: number } | { ok: false; code: AccessErrorCode }`.
  - `DeviceApi.redeemToken(token: string): Promise<RedeemResult>`. Error P0001 dengan kode akses → `{ ok:false, code }`; error lain (jaringan, `forbidden`) dilempar sebagai `DeviceApiError`.
  - `FakeDeviceApi.redeemResults: RedeemResult[]` (antrean jawaban; default `{ok:true, orderId:'o1', compartmentNumber:1}`).
  - Engine: event `{ type: 'redeem_rejected'; code: AccessErrorCode; now }`, `KioskMessage` tambahan `{ kind: 'rejected'; code: AccessErrorCode }`, konstanta `REJECTED_MESSAGE_MS = 5000`. Prioritas kiosk: `offline` > `door_left_open` > `rejected` (5 detik sejak event) > `open` > `idle`. State menyimpan `rejected: { code; at } | null`. Pintu tetap dibuka lewat unlock command realtime yang sudah ada; tidak ada event "accepted" di engine, cukup log `info`.
  - `KioskPanel` merender `accessErrorCopy[code].title` (merah, tebal) + `hint`.

- [ ] **Step 1: Write the failing tests**
```ts
// engine.test.ts
it('shows a rejection for 5 s, then falls back', () => {
  const s = reduce(loaded(), { type: 'redeem_rejected', code: 'overdue_fee_unpaid', now: 1000 }).state;
  expect(s.kiosk).toEqual({ kind: 'rejected', code: 'overdue_fee_unpaid' });
  expect(reduce(s, { type: 'tick', now: 6001 }).state.kiosk).toEqual({ kind: 'idle' });
});
it('offline still wins over a rejection', () => { /* connection false → offline */ });
```
```tsx
// KioskPanel.test.tsx
it('shows the overdue rejection with its hint', () => {
  renderKiosk({ message: { kind: 'rejected', code: 'overdue_fee_unpaid' } });
  expect(screen.getByText('Biaya penyimpanan tambahan belum dibayar')).toBeInTheDocument();
  expect(screen.getByText('Bayar di aplikasi LOKTA untuk mendapatkan QR baru')).toBeInTheDocument();
});
```
```ts
// supabaseApi.integration.test.ts (seed: customer LKT000103 ready at MRT Fatmawati = device-1)
it('redeems a customer QR at the right station and refuses it elsewhere', async () => {
  // customer: issue_access_token(LKT000103 id) → token
  // device-2: redeemToken(token) → { ok:false, code:'wrong_station' }
  // device-1: redeemToken(token) → { ok:true, compartmentNumber: 1 }
});
```
- [ ] **Step 2: Run** — `pnpm --filter @lokta/web test` · Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — `pnpm --filter @lokta/web test && pnpm db:reset && pnpm --filter @lokta/web test:integration` · Expected: PASS.
- [ ] **Step 5: Commit** — `feat(web): redeem customer QR codes and show rejection reasons on the kiosk`

---

### Task 7: Pemindai kiosk (webcam + input manual) dan demo

**Files:**
- Create: `apps/web/src/components/KioskScanner.tsx`, `apps/web/src/components/KioskScanner.test.tsx`, `apps/web/src/device/camera.ts`
- Modify: `apps/web/src/components/SimulatorScreen.tsx`, `apps/web/src/copy.ts`, `apps/web/README.md`, `supabase/README.md`

**Interfaces:**
- Consumes: `parseLoktaQr` (shared), `DeviceApi.redeemToken` (T6), event `redeem_rejected` (T6).
- Produces:
  - `type StartCamera = (video: HTMLVideoElement, onText: (text: string) => void) => Promise<() => void>`. Default `startZxingCamera` di `camera.ts` memakai `BrowserQRCodeReader.decodeFromVideoDevice(undefined, video, cb)` dan mengembalikan fungsi stop.
  - `KioskScanner({ onToken, onInvalid, startCamera = startZxingCamera, now = Date.now })`:
    - tombol `copy.scanner.camera` ("Pindai QR pelanggan") menyalakan/mematikan kamera;
    - form `copy.scanner.manualLabel` ("Kode akses") + tombol `copy.scanner.submit` ("Buka") menerima `LOKTA:A:lk_…` atau `lk_…` mentah;
    - hasil `parseLoktaQr`: `access` → `onToken(token)`; `station` atau `invalid` → `onInvalid()`;
    - **token yang sama diabaikan selama 5 detik** (`SCAN_DEBOUNCE_MS = 5000`);
    - error izin kamera → teks `copy.scanner.cameraDenied` ("Izin kamera ditolak — gunakan kode akses").
  - `SimulatorScreen`: `onToken` → `api.redeemToken` → `{ok:false}` → `dispatch({type:'redeem_rejected', code})`. `onInvalid` → `redeem_rejected` `invalid_token`. Error jaringan → log error.

- [ ] **Step 1: Write the failing tests** — `KioskScanner.test.tsx` (fake `startCamera` yang menyimpan `onText`):
```tsx
it('redeems an access QR from the camera once per 5 s', async () => {
  // emit 'LOKTA:A:lk_abc' three times within 1 s → onToken called once with 'lk_abc'
  // advance now by 5001 ms, emit again → called twice
});
it('accepts a pasted raw token or full QR text', () => { /* 'lk_abc' and 'LOKTA:A:lk_abc' → onToken('lk_abc') */ });
it('rejects station QR codes and junk', () => { /* encodeStationQr(...) and 'hello' → onInvalid twice, onToken never */ });
it('falls back to manual entry when camera permission is denied', async () => {
  // startCamera rejects NotAllowedError → 'Izin kamera ditolak — gunakan kode akses' visible, form still usable
});
it('stops the camera on unmount', async () => { /* stop fn called */ });
```
Plus `SimulatorScreen.test.tsx`: paste token yang ditolak fake (`{ok:false, code:'access_revoked'}`) → kiosk menampilkan *"QR ini sudah tidak berlaku"*.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; tambah dependensi `@zxing/browser`. README web, **demo Mode 2 & overdue** (SQL di Studio sebagai customer demo):
  1. `select issue_access_token('<id LKT000103>')` → tempel `qr` ke "Kode akses" di simulator device-1 → loker #1 terbuka → ambil paket → tutup → `completed`.
  2. Untuk order `LKT000104` (MRT Cipete Raya, device-2): terbitkan token, lalu sebagai postgres `update orders set ready_at = now() - interval '25 hours'` → tempel token → kiosk: *"Biaya penyimpanan tambahan belum dibayar"*.
  3. `verify_pin('123456')` → `pay_overdue(..., 'lokta_credit', <ticket>)` → tempel token lama → *"QR ini sudah tidak berlaku"* → terbitkan token baru → loker terbuka.
- [ ] **Step 4: Run semua** — `pnpm test`, `pnpm db:reset && pnpm db:test`, `pnpm --filter @lokta/web test:integration`, `pnpm --filter @lokta/web build` · Expected: semua hijau.
- [ ] **Step 5: Verifikasi di browser** — jalankan demo langkah 1–3 di Browser pane dengan input manual (webcam tidak tersedia di pane; jalur kamera diuji lewat fake `startCamera`). Expected: pesan kiosk dan status order sesuai.
- [ ] **Step 6: Commit** — `feat(web): add kiosk QR scanner for customer access codes`

---

## Definition of Done (Plan 3a)

- `pnpm test`, `pnpm db:test` (setelah `pnpm db:reset`), `pnpm --filter @lokta/web test:integration`, dan build web hijau.
- Demo manual: QR customer membuka loker di stasiun yang benar, ditolak di stasiun lain, ditolak setelah overdue, QR lama ditolak setelah bayar, QR baru membuka.
- 7 commit conventional (satu per task). Plan 3b (app mobile) memakai RPC dan `accessErrorCopy` dari plan ini.
