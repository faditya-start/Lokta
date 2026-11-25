# LOKTA Plan 1 — Fondasi: Monorepo, Shared, Database & RPC

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun monorepo LOKTA, paket `@lokta/shared`, dan backend Supabase (schema, RLS, RPC, seed) sehingga seluruh siklus order — pesan → bayar → kurir drop-off → customer ambil — berjalan dan teruji di database.

**Architecture:** pnpm workspace dengan `packages/shared` (TypeScript murni: konstanta domain, parser QR, skor AI Locker Advisor) dan `supabase/` (migrations, pgTAP tests, seed). Semua logika yang harus dipercaya (harga, reservasi, validasi unlock, transisi status) hidup di fungsi Postgres `security definer` yang dipanggil lewat `supabase.rpc()`; klien hanya membaca tabel lewat RLS. Simulator loker login sebagai akun ber-role `device` yang terikat ke satu stasiun — kontrak yang sama nanti dipakai ESP32.

**Tech Stack:** Node 24, pnpm 10, TypeScript 5, Vitest, Supabase CLI (via `pnpm dlx supabase`, butuh Docker), Postgres 15 + pgTAP + pgcrypto + pg_cron.

**Spec:** [`prd.md`](../../../prd.md) · Roadmap: [`2026-11-26-lokta-roadmap.md`](2026-11-26-lokta-roadmap.md)

## Global Constraints

- Bahasa default Indonesia, Inggris sebagai kedua (label status disediakan `id` dan `en`).
- Ukuran kompartemen: `S`, `M`, `L` (Small/Medium/Large).
- Tarif (asumsi roadmap): S Rp5.000, M Rp8.000, L Rp12.000, biaya layanan Rp2.000, simpan gratis 24 jam.
- Reservasi menunggu pembayaran ditahan **15 menit**.
- QR stasiun berganti setiap **30 detik**; kode manual **6 karakter**.
- Token akses (Mode 2) sekali pakai, berlaku **5 menit** (tabel disiapkan di plan ini, dipakai Plan 5).
- Heartbeat stasiun tiap 15 detik; dianggap offline bila tidak ada heartbeat > **45 detik**.
- Advisor: `score = 0.45·S_jarak + 0.35·S_ketersediaan + 0.20·S_keamanan`, radius default **5 km**, 3 rekomendasi teratas.
- PIN LOKTA Credit 6 digit, disimpan sebagai hash bcrypt (`crypt()` pgcrypto), tidak pernah dikembalikan ke klien.
- RLS aktif di setiap tabel `public`; service-role key tidak pernah dipakai di app/web.
- Nama di UI/data: **"LOKTA Credit"**, **"LOKTA Station Pickup"** (bukan "Raildrop").
- Status order: `pending_payment, awaiting_dropoff, in_transit, ready_for_pickup, picked_up, completed, expired, cancelled, overdue`.
- Status kompartemen: `available, reserved, occupied, maintenance`; `door_state`: `locked, open`.
- Setiap task diakhiri commit **Conventional Commits** dengan trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Kompartemen terakhir diperebutkan** — dua `create_order` untuk ukuran yang sama ketika tinggal satu kompartemen: yang kedua harus gagal dengan `no_compartment_available`, bukan memakai kompartemen yang sama. → Task 5 (`create_order` memakai `for update skip locked`; test "second order fails when full").
2. **QR difoto lalu dipakai ulang** — nonce yang sudah diganti/kedaluwarsa harus ditolak `qr_expired`. → Task 6.
3. **Scan di stasiun yang salah** — customer dengan order di MRT Fatmawati memindai kiosk Cipete: `no_eligible_order`, tidak ada pintu terbuka. → Task 6.
4. **Pintu ditutup tanpa paket saat drop-off** — order tetap `awaiting_dropoff`/`in_transit`, kompartemen tetap `reserved`, kurir bisa scan ulang. → Task 6.
5. **Bayar setelah reservasi lewat 15 menit / PIN salah / saldo kurang** — pembayaran ditolak, saldo tidak berubah. → Task 5.

---

## File Structure

```
lokta/
├── package.json                 # scripts root: test, db:*
├── pnpm-workspace.yaml          # packages/*, apps/*
├── tsconfig.base.json
├── .gitattributes               # eol=lf
├── packages/shared/
│   ├── package.json             # @lokta/shared
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts             # re-export
│       ├── qr.ts / qr.test.ts           # format & parser QR
│       ├── domain.ts / domain.test.ts   # status, ukuran, label, tab
│       ├── advisor.ts / advisor.test.ts # skor & ranking stasiun
│       └── database.types.ts            # hasil `supabase gen types`
└── supabase/
    ├── config.toml
    ├── migrations/
    │   ├── 20261126000001_schema.sql
    │   ├── 20261126000002_test_helpers.sql
    │   ├── 20261126000003_rls.sql
    │   ├── 20261126000004_order_rpc.sql
    │   ├── 20261126000005_unlock_rpc.sql
    │   └── 20261126000006_availability_realtime.sql
    ├── seed.sql
    └── tests/database/
        ├── 01_schema.test.sql
        ├── 02_rls.test.sql
        ├── 03_orders.test.sql
        ├── 04_unlock.test.sql
        └── 05_availability.test.sql
```

---

### Task 1: Monorepo + parser QR di `@lokta/shared`

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.gitattributes`
- Create: `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`, `packages/shared/src/qr.ts`
- Test: `packages/shared/src/qr.test.ts`

**Interfaces:**
- Produces:
  - `type LoktaQr = { kind: 'station'; stationId: string; nonce: string } | { kind: 'access'; token: string } | { kind: 'invalid'; reason: 'not_lokta' | 'malformed' }`
  - `encodeStationQr(stationId: string, nonce: string): string` → `"LOKTA:S:<stationId>:<nonce>"`
  - `encodeAccessQr(token: string): string` → `"LOKTA:A:<token>"`
  - `parseLoktaQr(text: string): LoktaQr`
  - Root scripts: `pnpm test` (vitest semua paket), `pnpm db:start`, `pnpm db:reset`, `pnpm db:test`, `pnpm db:types`

- [ ] **Step 1: Scaffold workspace**

Root `package.json` (`"private": true`, `"packageManager": "pnpm@10.28.2"`), devDeps `typescript`, `vitest`, `supabase`. Scripts:
```json
{
  "test": "pnpm -r --if-present test",
  "db:start": "supabase start",
  "db:reset": "supabase db reset",
  "db:test": "supabase test db",
  "db:types": "supabase gen types typescript --local > packages/shared/src/database.types.ts"
}
```
`pnpm-workspace.yaml`: `packages: ["packages/*", "apps/*"]`. `tsconfig.base.json`: `strict: true`, `target: ES2022`, `module: ESNext`, `moduleResolution: Bundler`. `.gitattributes`: `* text=auto eol=lf`. `packages/shared/package.json`: name `@lokta/shared`, `"main": "src/index.ts"`, script `"test": "vitest run"`. Jalankan `pnpm install`.

- [ ] **Step 2: Write the failing test** — `packages/shared/src/qr.test.ts`

```ts
import { describe, expect, it } from 'vitest';
import { encodeAccessQr, encodeStationQr, parseLoktaQr } from './qr';

const SID = '6f1c2a40-0000-4000-8000-000000000001';

describe('parseLoktaQr', () => {
  it('round-trips a station QR', () => {
    expect(parseLoktaQr(encodeStationQr(SID, 'a1b2c3d4'))).toEqual({ kind: 'station', stationId: SID, nonce: 'a1b2c3d4' });
  });
  it('round-trips an access QR', () => {
    expect(parseLoktaQr(encodeAccessQr('tok_123'))).toEqual({ kind: 'access', token: 'tok_123' });
  });
  it('trims whitespace and newlines from scanners', () => {
    expect(parseLoktaQr(`  ${encodeStationQr(SID, 'abc')}\n`).kind).toBe('station');
  });
  it('rejects non-LOKTA content', () => {
    expect(parseLoktaQr('https://example.com')).toEqual({ kind: 'invalid', reason: 'not_lokta' });
  });
  it('rejects malformed station ids and empty parts', () => {
    expect(parseLoktaQr('LOKTA:S:not-a-uuid:abc')).toEqual({ kind: 'invalid', reason: 'malformed' });
    expect(parseLoktaQr(`LOKTA:S:${SID}:`)).toEqual({ kind: 'invalid', reason: 'malformed' });
    expect(parseLoktaQr('LOKTA:A:')).toEqual({ kind: 'invalid', reason: 'malformed' });
    expect(parseLoktaQr('LOKTA:X:foo')).toEqual({ kind: 'invalid', reason: 'malformed' });
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm --filter @lokta/shared test`
Expected: FAIL — `Cannot find module './qr'` / exports undefined.

- [ ] **Step 4: Implement `qr.ts`** dengan signature di Interfaces. Validasi UUID dengan regex `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$` (case-insensitive). Re-export dari `index.ts`.

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm --filter @lokta/shared test`
Expected: PASS (5 tests).

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json .gitattributes packages/shared
git commit -m "feat(shared): scaffold pnpm monorepo and add LOKTA QR codec"
```

---

### Task 2: Domain constants & AI Locker Advisor

**Files:**
- Create: `packages/shared/src/domain.ts`, `packages/shared/src/advisor.ts`
- Test: `packages/shared/src/domain.test.ts`, `packages/shared/src/advisor.test.ts`
- Modify: `packages/shared/src/index.ts` (re-export)

**Interfaces:**
- Produces (`domain.ts`):
  - `ORDER_STATUSES` (tuple sesuai Global Constraints), `type OrderStatus`
  - `COMPARTMENT_SIZES = ['S','M','L'] as const`, `type CompartmentSize`
  - `SIZE_INFO: Record<CompartmentSize, { label: { id: string; en: string }; dimsCm: [number, number, number]; examples: { id: string; en: string } }>` — S `[30,20,10]` dokumen/aksesori kecil; M `[40,30,20]` pakaian/sepatu; L `[50,40,40]` paket besar/elektronik.
  - `ORDER_STATUS_LABEL: Record<OrderStatus, { id: string; en: string }>`
  - `type OrderTab = 'all' | 'in_transit' | 'pick_up' | 'completed'`; `orderTab(status: OrderStatus): Exclude<OrderTab,'all'> | null` — `awaiting_dropoff|in_transit → 'in_transit'`, `ready_for_pickup|overdue → 'pick_up'`, `picked_up|completed → 'completed'`, lainnya `null`.
  - `RESERVATION_HOLD_MIN = 15`, `STATION_QR_ROTATE_SEC = 30`, `HEARTBEAT_SEC = 15`, `OFFLINE_AFTER_SEC = 45`
- Produces (`advisor.ts`):
  - `type StationStats = { stationId: string; lat: number; lng: number; isOnline: boolean; availableOfSize: number; totalOfSize: number; predictedOccupancy: number /*0..1, default 0.5*/; anomalies30d: number }`
  - `type AdvisorConfig = { wDistance: number; wAvailability: number; wSecurity: number; radiusKm: number }`, `DEFAULT_ADVISOR_CONFIG = { wDistance: 0.45, wAvailability: 0.35, wSecurity: 0.20, radiusKm: 5 }`
  - `haversineKm(a: {lat:number;lng:number}, b: {lat:number;lng:number}): number`
  - `type StationScore = { stationId: string; score: number /*0..100, 1 desimal*/; distanceKm: number; eligible: boolean; reasons: AdvisorReason[] }`, `type AdvisorReason = 'nearest' | 'many_available' | 'almost_full' | 'no_incident' | 'offline' | 'no_size'`
  - `scoreStation(user: {lat:number;lng:number}, s: StationStats, cfg?: AdvisorConfig): StationScore`
  - `rankStations(user, stations: StationStats[], cfg?, limit = 3): StationScore[]` — hanya `eligible`, urut skor menurun, seri → jarak terdekat.

Rumus (dari PRD §9):
```
S_jarak        = max(0, 1 - distanceKm / radiusKm)
S_ketersediaan = totalOfSize == 0 ? 0 : (availableOfSize / totalOfSize) * (1 - predictedOccupancy)
S_keamanan     = isOnline ? 1 - min(1, anomalies30d / 5) : 0
score          = round1(100 * (wD*S_jarak + wA*S_ketersediaan + wS*S_keamanan))
eligible       = isOnline && availableOfSize > 0 && distanceKm <= radiusKm
reasons: 'offline' bila !isOnline; 'no_size' bila availableOfSize==0;
         'almost_full' bila availableOfSize/totalOfSize < 0.2 (dan >0);
         'many_available' bila rasio >= 0.5; 'no_incident' bila anomalies30d==0 && isOnline;
         'nearest' diberikan rankStations ke hasil eligible dengan distanceKm terkecil.
```

- [ ] **Step 1: Write the failing tests**

`domain.test.ts`:
```ts
it('maps statuses to My Orders tabs', () => {
  expect(orderTab('awaiting_dropoff')).toBe('in_transit');
  expect(orderTab('ready_for_pickup')).toBe('pick_up');
  expect(orderTab('overdue')).toBe('pick_up');
  expect(orderTab('completed')).toBe('completed');
  expect(orderTab('pending_payment')).toBeNull();
});
it('has an id and en label for every status', () => {
  for (const s of ORDER_STATUSES) { expect(ORDER_STATUS_LABEL[s].id).toBeTruthy(); expect(ORDER_STATUS_LABEL[s].en).toBeTruthy(); }
});
```

`advisor.test.ts`:
```ts
const user = { lat: -6.2925, lng: 106.7975 };          // dekat MRT Fatmawati
const base: StationStats = { stationId: 'a', lat: -6.2925, lng: 106.7975, isOnline: true,
  availableOfSize: 5, totalOfSize: 10, predictedOccupancy: 0.2, anomalies30d: 0 };

it('haversine ~1.11 km per 0.01° latitude', () => {
  expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0.01, lng: 0 })).toBeCloseTo(1.112, 2);
});
it('scores a station at the user location', () => {
  // 0.45*1 + 0.35*(0.5*0.8) + 0.20*1 = 0.79 → 79
  expect(scoreStation(user, base).score).toBe(79);
});
it('offline station is ineligible and scores security 0', () => {
  const r = scoreStation(user, { ...base, isOnline: false });
  expect(r.eligible).toBe(false); expect(r.reasons).toContain('offline'); expect(r.score).toBe(59);
});
it('station without the requested size is ineligible', () => {
  expect(scoreStation(user, { ...base, availableOfSize: 0 }).reasons).toContain('no_size');
});
it('station beyond radius is ineligible', () => {
  expect(scoreStation(user, { ...base, lat: user.lat + 0.1 }).eligible).toBe(false);
});
it('ranks top 3 eligible, ties broken by distance, marks nearest', () => {
  const s = (id: string, dLat: number, extra: Partial<StationStats> = {}) => ({ ...base, stationId: id, lat: user.lat + dLat, ...extra });
  const ranked = rankStations(user, [s('far', 0.03), s('near', 0.005), s('off', 0, { isOnline: false }), s('mid', 0.01), s('full', 0, { availableOfSize: 0 })]);
  expect(ranked.map(r => r.stationId)).toEqual(['near', 'mid', 'far']);
  expect(ranked[0].reasons).toContain('nearest');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @lokta/shared test`
Expected: FAIL — modul `./domain` & `./advisor` tidak ada.

- [ ] **Step 3: Implement `domain.ts` dan `advisor.ts`** sesuai Interfaces & rumus. `round1(x) = Math.round(x*10)/10`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @lokta/shared test`
Expected: PASS (semua test qr + domain + advisor).

- [ ] **Step 5: Commit**

```bash
git add packages/shared
git commit -m "feat(shared): add domain constants and AI Locker Advisor scoring"
```

---

### Task 3: Supabase init, schema & test helpers

**Files:**
- Create: `supabase/config.toml` (via `pnpm exec supabase init`), `supabase/migrations/20261126000001_schema.sql`, `supabase/migrations/20261126000002_test_helpers.sql`
- Test: `supabase/tests/database/01_schema.test.sql`

**Interfaces:**
- Produces — enum: `user_role ('customer','courier','admin','device')`, `order_status` (Global Constraints), `compartment_size ('S','M','L')`, `compartment_status`, `door_state ('locked','open')`, `payment_method ('lokta_credit','dana','gopay','shopeepay')`, `payment_status ('pending','success','failed')`, `unlock_status ('pending','executed','failed')`, `anomaly_type ('forced_open','sensor_error','offline','low_battery','door_left_open','overheat')`, `severity ('low','medium','high')`.
- Produces — tabel (kolom sesuai PRD §10, ditambah):
  - `profiles(id uuid pk → auth.users on delete cascade, full_name text, phone text, address text, avatar_url text, role user_role not null default 'customer', station_id uuid null → stations /*hanya role device*/, pin_hash text, language text not null default 'id', created_at)`; trigger `on auth.users insert` → buat `profiles` dari `raw_user_meta_data` (`full_name`, `phone`), role selalu `customer`.
  - `stations(id, name, type text check in ('mrt','krl','lrt','apartment','office','campus'), address, lat double precision, lng double precision, is_online bool default false, battery_pct int, solar_watt int, last_heartbeat_at timestamptz, current_nonce text, current_short_code char(6), nonce_expires_at timestamptz, prev_nonce text)`
  - `compartments(id, station_id, number int, size compartment_size, status compartment_status default 'available', door_state door_state default 'locked', has_parcel bool default false, temperature_c numeric(4,1), unique(station_id, number))`
  - `orders(id, code text unique /* 'LKT' + 6 digit */, customer_id, courier_id null, station_id, compartment_id, package_ref text, source text check in ('app','ecommerce'), shop_name text, items jsonb default '[]', size compartment_size, pickup_window tstzrange null, status order_status default 'pending_payment', base_price int, service_fee int, discount int default 0, total int, reserved_until timestamptz, paid_at, ready_at, picked_up_at, created_at)`
  - `order_events(id, order_id, status order_status, description text, location text, lat, lng, created_at)`
  - `payments(id, order_id, method payment_method, amount int, status payment_status, created_at)`
  - `wallets(user_id pk, balance int not null default 0 check (balance >= 0))`, `wallet_transactions(id, user_id, amount int /* + topup, - bayar */, kind text check in ('topup','payment','refund'), order_id null, created_at)`
  - `unlock_commands(id, station_id, compartment_id, order_id null, actor_id, purpose text check in ('dropoff','pickup','admin'), reason text, status unlock_status default 'pending', created_at, executed_at)`
  - `compartment_events(id, compartment_id, type text check in ('door_open','door_close','parcel_in','parcel_out','temp'), payload jsonb, created_at)`
  - `anomalies(id, station_id, compartment_id null, type anomaly_type, severity, note text, created_at, resolved_at, resolved_by)`
  - `notifications(id, user_id, type text, title text, body text, data jsonb, read_at, created_at)`, `push_tokens(user_id, token text, primary key(user_id, token))`
  - `access_tokens(order_id, token_hash text, expires_at, used_at)`
  - `promos(code text pk, kind text check in ('percent','fixed'), value int, valid_until timestamptz, quota int)`
  - `pricing_config(size compartment_size pk, base_price int)` + baris tunggal `app_config(id bool pk default true check(id), service_fee int, free_storage_hours int, reservation_hold_min int, overdue_fee int, overdue_block_hours int)`
  - `advisor_config(id bool pk default true check(id), w_distance numeric, w_availability numeric, w_security numeric, radius_km numeric)`
  - `audit_logs(id, actor_id, action text, target text, reason text, created_at)`
  - Migration juga meng-insert nilai default `pricing_config`, `app_config`, `advisor_config` dari Global Constraints (overdue_fee 2000, overdue_block_hours 12).
- Produces — helper (`20261126000002_test_helpers.sql`, schema `tests`, tidak diekspos API):
  - `tests.create_user(email text, role user_role default 'customer', station uuid default null) returns uuid` — insert `auth.users`, lalu set `profiles.role/station_id`, buat `wallets` row.
  - `tests.authenticate_as(uid uuid) returns void` — `set local role authenticated` + `set_config('request.jwt.claims', json_build_object('sub', uid, 'role','authenticated')::text, true)`.
  - `tests.clear_auth() returns void` — kembali ke role `postgres`.

- [ ] **Step 1: Init Supabase dan start stack**

Run: `pnpm exec supabase init` lalu `pnpm db:start`
Expected: output berisi `API URL: http://127.0.0.1:54321` dan `DB URL`.

- [ ] **Step 2: Write the failing test** — `01_schema.test.sql`

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);
select has_table('public', t, t) from unnest(array['profiles','stations','compartments','orders','unlock_commands']) t;
select is((select base_price from pricing_config where size = 'M'), 8000, 'medium price is Rp8.000');
select * from finish();
rollback;
```
(Tambahkan satu test: user baru via `tests.create_user('a@test.local')` otomatis punya `profiles.role = 'customer'` — naikkan `plan` menjadi 7.)

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm db:test`
Expected: FAIL — `relation "profiles" does not exist` / test `has_table` not ok.

- [ ] **Step 4: Tulis kedua migration** sesuai Interfaces (aktifkan `pgcrypto`, `pg_cron` di migration schema).

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm db:reset && pnpm db:test`
Expected: `01_schema.test.sql .. ok`, `All tests successful.`

- [ ] **Step 6: Commit**

```bash
git add supabase
git commit -m "feat(db): add LOKTA schema, default config and pgTAP helpers"
```

---

### Task 4: Row Level Security

**Files:**
- Create: `supabase/migrations/20261126000003_rls.sql`
- Test: `supabase/tests/database/02_rls.test.sql`

**Interfaces:**
- Consumes: tabel & helper Task 3.
- Produces — fungsi `public.auth_role() returns user_role` (stable, security definer, baca `profiles` untuk `auth.uid()`; jangan dinamai `current_role` — itu fungsi bawaan SQL), `public.current_station() returns uuid`.
- Kebijakan (semua tabel `enable row level security`; **tidak ada** policy insert/update/delete untuk `authenticated` di `orders`, `payments`, `wallets`, `compartments`, `stations`, `unlock_commands` — semua mutasi lewat RPC):

| Tabel | select |
|---|---|
| `profiles` | diri sendiri; admin semua. Update diri sendiri hanya kolom `full_name, phone, address, avatar_url, language` (kolom `role, station_id, pin_hash` dicabut lewat `revoke update` + `grant update(cols)`). Kolom `pin_hash` tidak boleh di-select: `revoke select (pin_hash)`. |
| `stations`, `compartments`, `promos`(hanya yang valid), `pricing_config`, `app_config`, `advisor_config` | semua `authenticated` |
| `orders`, `order_events`, `payments` | customer pemilik; kurir bila `courier_id = auth.uid()` **atau** status `awaiting_dropoff/in_transit` dan `courier_id is null`; admin semua; device bila `station_id = current_station()` |
| `wallets`, `wallet_transactions`, `notifications`, `push_tokens` | milik sendiri (notifications: update `read_at` milik sendiri; push_tokens: insert/delete milik sendiri) |
| `unlock_commands`, `compartment_events` | device stasiunnya; admin; actor sendiri |
| `anomalies`, `audit_logs` | admin (anomalies juga device stasiunnya) |

- [ ] **Step 1: Write the failing test** — `02_rls.test.sql`

Siapkan: 2 customer (A, B), 1 kurir, 1 admin, 1 stasiun + kompartemen, order milik A (insert sebagai `postgres`). Assertions:
```sql
select tests.authenticate_as(:'cust_b');   -- pakai \set atau CTE; simpan uuid di temp table
select is((select count(*)::int from orders), 0, 'customer B cannot see A''s order');
select tests.authenticate_as(:'cust_a');
select is((select count(*)::int from orders), 1, 'customer A sees own order');
select throws_ok($$ update orders set total = 0 $$, '42501', null, 'customer cannot update orders directly');
select throws_ok($$ update profiles set role = 'admin' where id = auth.uid() $$, '42501', null, 'customer cannot escalate role');
select throws_ok($$ select pin_hash from profiles $$, '42501', null, 'pin_hash not readable');
select tests.authenticate_as(:'courier');
select is((select count(*)::int from orders), 1, 'courier sees unassigned awaiting order');
select tests.authenticate_as(:'admin');
select is((select count(*)::int from orders), 1, 'admin sees all');
```
(Order A di-insert dengan status `awaiting_dropoff`. Gunakan temp table `ids(name text, id uuid)` + subquery karena pgTAP berjalan di psql.)

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm db:test`
Expected: FAIL — customer B melihat 1 order (RLS belum aktif).

- [ ] **Step 3: Tulis `20261126000003_rls.sql`** sesuai tabel kebijakan.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm db:reset && pnpm db:test`
Expected: `All tests successful.`

- [ ] **Step 5: Commit**

```bash
git add supabase
git commit -m "feat(db): enforce row level security per role"
```

---

### Task 5: RPC order — quote, create, PIN, pay, expire

**Files:**
- Create: `supabase/migrations/20261126000004_order_rpc.sql`
- Test: `supabase/tests/database/03_orders.test.sql`

**Interfaces:**
- Consumes: Task 3–4.
- Produces (semua `security definer`, `set search_path = public`, `grant execute to authenticated`; error memakai `raise exception '<code>' using errcode = 'P0001'` dengan kode persis di bawah):
  - `quote_price(p_size compartment_size, p_promo text default null) returns jsonb` → `{"base_price":int,"service_fee":int,"discount":int,"total":int,"promo_valid":bool}`. Promo `percent` = floor(base*value/100); `fixed` = min(value, base). Promo tidak valid → discount 0, `promo_valid:false` (tidak error).
  - `create_order(p_station uuid, p_size compartment_size, p_package_ref text, p_pickup_window tstzrange default null, p_promo text default null, p_source text default 'app', p_shop_name text default null, p_items jsonb default '[]') returns orders` — hanya role `customer`; pilih kompartemen `available` ukuran tsb di stasiun dengan `for update skip locked` (urut `number`), set `reserved`; order `pending_payment`, `reserved_until = now() + hold`, `code = 'LKT' || lpad(random 6 digit)`; tulis `order_events`. Error: `no_compartment_available`, `station_offline` (bila `is_online = false`), `forbidden`.
  - `set_pin(p_pin text) returns void` — `^[0-9]{6}$` else `invalid_pin_format`; simpan `crypt(p_pin, gen_salt('bf'))`.
  - `pay_order(p_order uuid, p_method payment_method, p_pin text default null) returns orders` — pemilik saja (`forbidden`); status harus `pending_payment` (`invalid_status`); `reserved_until > now()` else set order `expired`, lepas kompartemen, lalu `reservation_expired`; `lokta_credit`: PIN wajib & cocok (`pin_not_set` / `invalid_pin`), saldo ≥ total (`insufficient_balance`), kurangi saldo + `wallet_transactions(kind='payment', amount=-total)`; metode lain disimulasikan selalu sukses. Insert `payments(status='success')`, order → `awaiting_dropoff`, `paid_at = now()`, event + `notifications(type='payment_success')`.
  - `topup_wallet(p_amount int) returns int` (saldo baru) — 10.000 ≤ amount ≤ 5.000.000 else `invalid_amount`; simulasi.
  - `expire_reservations() returns int` — order `pending_payment` dengan `reserved_until <= now()` → `expired`, kompartemen → `available`; dijadwalkan `cron.schedule('expire-reservations', '* * * * *', 'select expire_reservations()')`.

- [ ] **Step 1: Write the failing tests** — `03_orders.test.sql`

Setup: stasiun online dengan **satu** kompartemen `M`; customer A & B; A `set_pin('123456')` dan saldo 20.000.
```sql
select is((quote_price('M')->>'total')::int, 10000, 'M = 8000 + 2000 fee');
select is((quote_price('M','DISKON50')->>'discount')::int, 4000, '50% promo on base');
select is((quote_price('M','NOPE')->>'promo_valid')::bool, false, 'unknown promo ignored');
-- as A
select is((create_order(:station,'M','RESI-1')).status, 'pending_payment'::order_status, 'order created');
select is((select status from compartments where station_id = :station), 'reserved'::compartment_status, 'compartment reserved');
-- as B
select throws_ok($$ select create_order(<station>,'M','RESI-2') $$, 'P0001', 'no_compartment_available', 'second order fails when full');
-- as A
select throws_ok($$ select pay_order(<order>,'lokta_credit','000000') $$, 'P0001', 'invalid_pin', 'wrong PIN rejected');
select is((select balance from wallets where user_id = auth.uid()), 20000, 'balance unchanged after wrong PIN');
select is((pay_order(<order>,'lokta_credit','123456')).status, 'awaiting_dropoff'::order_status, 'paid with credit');
select is((select balance from wallets where user_id = auth.uid()), 10000, 'balance deducted by total');
select throws_ok($$ select pay_order(<order>,'dana') $$, 'P0001', 'invalid_status', 'cannot pay twice');
-- order kedua di stasiun lain, paksa reserved_until lewat (sebagai postgres), lalu bayar
select throws_ok($$ select pay_order(<order2>,'gopay') $$, 'P0001', 'reservation_expired', 'expired reservation rejected');
select is((select status from orders where id = <order2>), 'expired'::order_status, 'order marked expired');
select is(expire_reservations(), 0, 'nothing left to expire');
```
(Seed promo `DISKON50` percent 50 di setup test. Insufficient balance: order ketiga `L` dengan saldo 10.000 → `insufficient_balance`.)

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm db:test`
Expected: FAIL — `function quote_price(...) does not exist`.

- [ ] **Step 3: Tulis `20261126000004_order_rpc.sql`** sesuai Interfaces.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm db:reset && pnpm db:test`
Expected: `All tests successful.`

- [ ] **Step 5: Commit**

```bash
git add supabase
git commit -m "feat(db): add order, payment and reservation expiry RPCs"
```

---

### Task 6: RPC unlock & device — alur scan end-to-end

**Files:**
- Create: `supabase/migrations/20261126000005_unlock_rpc.sql`
- Test: `supabase/tests/database/04_unlock.test.sql`

**Interfaces:**
- Consumes: Task 3–5; format QR Task 1 (`LOKTA:S:<stationId>:<nonce>` — app mem-parse lalu mengirim `stationId` + `nonce`).
- Produces — dipanggil **device** (role `device`, stasiun = `current_station()`; selain itu `forbidden`):
  - `device_rotate_nonce() returns jsonb` → `{"nonce": text(16 hex), "short_code": text(6, A–Z tanpa I/O + 2–9), "expires_at": timestamptz}`; nonce lama disimpan di `prev_nonce` (diterima sampai `expires_at` lama + 5 detik toleransi jaringan).
  - `device_heartbeat(p_battery int, p_solar_watt int) returns void` — set `is_online=true`, `last_heartbeat_at=now()`.
  - `device_report(p_compartment uuid, p_type text, p_payload jsonb default '{}') returns void` — catat `compartment_events`, lalu:
    - `door_open` → `door_state='open'`; tandai `unlock_commands` pending terbaru kompartemen itu `executed`.
    - `parcel_in` / `parcel_out` → `has_parcel` true/false.
    - `door_close` → `door_state='locked'`, lalu evaluasi order aktif kompartemen:
      - order `awaiting_dropoff|in_transit` **dan** `has_parcel` → `ready_for_pickup`, `ready_at`, kompartemen `occupied`, event + notifikasi customer `type='ready_for_pickup'`, title `"Your package is ready for pickup!"`, body `"Locker #<number> at <station name>"`.
      - order `ready_for_pickup|overdue` **dan** `not has_parcel` → `picked_up`, `picked_up_at`, lalu langsung `completed`; kompartemen `available`; notifikasi `type='picked_up'`.
      - selain itu: tidak ada perubahan status (Review Focus #4).
  - `mark_offline_stations() returns int` — `is_online=false` bila `last_heartbeat_at < now() - 45s`; insert anomaly `offline`; cron tiap menit.
  - `mark_overdue_orders() returns int` — order `ready_for_pickup` dengan `ready_at < now() - free_storage_hours` → `overdue` + event + notifikasi `type='storage_overdue'`; cron tiap 10 menit. (Penagihan denda overdue di Plan 5.)
- Produces — dipanggil customer/kurir:
  - `request_unlock(p_station uuid, p_code text, p_order uuid default null) returns jsonb` — `p_code` boleh nonce (dari QR) atau `short_code` (input manual, case-insensitive). Validasi: cocok `current_nonce`/`current_short_code` dan `now() <= nonce_expires_at`, atau `prev_nonce` dalam toleransi → else `qr_expired`. Cari order eligible di stasiun itu: customer → milik sendiri & `ready_for_pickup|overdue`; kurir → `awaiting_dropoff|in_transit` dan (`courier_id = uid` atau `null`, lalu klaim `courier_id = uid`). Tidak ada → `no_eligible_order`. Lebih dari satu dan `p_order is null` → kembalikan `{"status":"choose_order","orders":[{id,code,compartment_number,size}]}` tanpa membuat command. Satu (atau `p_order` valid) → insert `unlock_commands(purpose='pickup'|'dropoff')` dan kembalikan `{"status":"unlocking","command_id":uuid,"compartment_number":int,"order_id":uuid}`.
  - `admin_unlock(p_compartment uuid, p_reason text) returns uuid` — admin saja; `reason` wajib (`reason_required`); insert `unlock_commands(purpose='admin')` + `audit_logs`.

- [ ] **Step 1: Write the failing tests** — `04_unlock.test.sql`

Setup: stasiun X (online) dengan kompartemen #1 `M`, stasiun Y; device untuk X; customer A dengan order paid (`awaiting_dropoff`) di X; kurir K.
```sql
-- device X
select ok((device_rotate_nonce()->>'nonce') is not null, 'device gets nonce');
-- simpan nonce N1, lalu rotate lagi → N2; set nonce_expires_at prev sudah lewat (as postgres)
-- as customer A sebelum drop
select throws_ok($$ select request_unlock(<X>, <N2>) $$, 'P0001', 'no_eligible_order', 'customer cannot open before drop-off');
select throws_ok($$ select request_unlock(<X>, <N1>) $$, 'P0001', 'qr_expired', 'stale QR rejected');
select throws_ok($$ select request_unlock(<Y>, <Y nonce>) $$, 'P0001', 'no_eligible_order', 'wrong station rejected');
-- as courier K
select is(request_unlock(<X>, <N2>)->>'status', 'unlocking', 'courier unlocks for drop-off');
select is((select courier_id from orders where id = <order>), <K>, 'courier claimed the order');
-- device: door_open lalu door_close TANPA parcel
select is((select status from orders where id = <order>), 'awaiting_dropoff'::order_status, 'closing empty door keeps order waiting');
-- device: kurir scan ulang → door_open, parcel_in, door_close
select is((select status from orders where id = <order>), 'ready_for_pickup'::order_status, 'parcel detected → ready');
select is((select count(*)::int from notifications where user_id = <A> and type = 'ready_for_pickup'), 1, 'customer notified');
-- as customer A, pakai short_code huruf kecil
select is(request_unlock(<X>, lower(<short_code>))->>'status', 'unlocking', 'manual short code works');
-- device: door_open, parcel_out, door_close
select is((select status from orders where id = <order>), 'completed'::order_status, 'pickup completes order');
select is((select status from compartments where id = <c1>), 'available'::compartment_status, 'compartment freed');
-- customer memanggil device_heartbeat
select throws_ok($$ select device_heartbeat(90, 40) $$, 'P0001', 'forbidden', 'non-device cannot report');
-- admin_unlock tanpa alasan
select throws_ok($$ select admin_unlock(<c1>, '') $$, 'P0001', 'reason_required', 'admin must give a reason');
```
Tambahkan kasus overdue: order `ready_for_pickup` dengan `ready_at = now() - interval '25 hours'` → `mark_overdue_orders()` mengembalikan 1 dan status menjadi `overdue`; customer tetap bisa `request_unlock` order overdue.

Tambahkan kasus `choose_order`: customer dengan dua order `ready_for_pickup` di X → `request_unlock` tanpa `p_order` mengembalikan `status = 'choose_order'` dan `jsonb_array_length(orders) = 2`, dan **tidak** ada `unlock_commands` baru.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm db:test`
Expected: FAIL — `function device_rotate_nonce() does not exist`.

- [ ] **Step 3: Tulis `20261126000005_unlock_rpc.sql`** sesuai Interfaces (nonce: `encode(gen_random_bytes(8),'hex')`; short code dari alfabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`).

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm db:reset && pnpm db:test`
Expected: `All tests successful.`

- [ ] **Step 5: Commit**

```bash
git add supabase
git commit -m "feat(db): add QR unlock flow and device event RPCs"
```

---

### Task 7: Availability RPC, Realtime, seed demo & generated types

**Files:**
- Create: `supabase/migrations/20261126000006_availability_realtime.sql`, `supabase/seed.sql`
- Test: `supabase/tests/database/05_availability.test.sql`
- Create (generated): `packages/shared/src/database.types.ts`; Modify: `packages/shared/src/index.ts`

**Interfaces:**
- Consumes: Task 2 `StationStats` (kolom output RPC sama persis dalam snake_case, sehingga klien memetakan 1:1 lalu memanggil `rankStations`).
- Produces:
  - `station_availability(p_size compartment_size) returns table(station_id uuid, name text, type text, lat float8, lng float8, is_online bool, available_of_size int, total_of_size int, available_total int, predicted_occupancy numeric, anomalies_30d int)` — `predicted_occupancy` = rata-rata rasio okupansi kompartemen ukuran tsb pada jam & hari-dalam-minggu yang sama selama 30 hari terakhir dari `compartment_events` (`parcel_in`/`parcel_out`); tanpa data → `0.5`.
  - Publication `supabase_realtime` menambahkan: `stations`, `compartments`, `orders`, `order_events`, `unlock_commands`, `notifications`.
  - `seed.sql`: 8 stasiun dengan koordinat nyata — MRT Fatmawati, MRT Cipete Raya, MRT Haji Nawi, MRT Blok M, Stasiun KRL Serpong, Stasiun KRL Tebet, Apartemen Kalibata City, Kampus UPN Veteran Jakarta (Pondok Labu); masing-masing 16 kompartemen (8 S, 5 M, 3 L), `is_online = true`. Akun demo dibuat lewat `auth.users` insert: `customer@lokta.test`, `courier@lokta.test`, `admin@lokta.test`, dan `device-<slug>@lokta.test` per stasiun; password demo yang sama untuk semuanya ditulis **hanya** di `seed.sql` dan `supabase/README.md`. Customer: saldo 150.000, PIN `123456`. Promo `LOKTA20` (percent 20). Histori 30 hari `compartment_events` acak deterministik (`setseed(0.42)`) + 1 order di setiap status untuk customer demo.
  - `packages/shared/src/database.types.ts` di-generate; `index.ts` mengekspor `type Database`.

- [ ] **Step 1: Write the failing test** — `05_availability.test.sql`

```sql
-- stasiun dengan 3 S (1 reserved), 1 M, tanpa histori
select is((select available_of_size from station_availability('S') where station_id = <st>), 2, 'counts available S');
select is((select total_of_size   from station_availability('S') where station_id = <st>), 3, 'counts total S');
select is((select predicted_occupancy from station_availability('S') where station_id = <st>), 0.5::numeric, 'defaults to 0.5 without history');
select is((select anomalies_30d from station_availability('S') where station_id = <st>), 0, 'no anomalies');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm db:test`
Expected: FAIL — `function station_availability(...) does not exist`.

- [ ] **Step 3: Tulis migration & `seed.sql`** sesuai Interfaces.

- [ ] **Step 4: Run tests & seed**

Run: `pnpm db:reset && pnpm db:test`
Expected: `All tests successful.`; `db reset` selesai tanpa error seed.

- [ ] **Step 5: Verifikasi seed lewat SQL**

Run: `pnpm exec supabase db query "select count(*) from stations; select count(*) from compartments;"` (atau `psql` ke DB URL lokal)
Expected: `8` dan `128`.

- [ ] **Step 6: Generate types & jalankan semua test**

Run: `pnpm db:types && pnpm test`
Expected: `database.types.ts` berisi `station_availability` dan `request_unlock` di `Functions`; vitest PASS.

- [ ] **Step 7: Commit**

```bash
git add supabase packages/shared
git commit -m "feat(db): add station availability, realtime publication and demo seed"
```

---

## Definition of Done (Plan 1)

- `pnpm test` dan `pnpm db:test` hijau dari `pnpm db:reset` yang bersih.
- Satu skenario dapat dijalankan manual di SQL editor Studio (`http://127.0.0.1:54323`): customer demo `create_order` → `pay_order` → device `device_rotate_nonce` → kurir `request_unlock` → device `door_open/parcel_in/door_close` → customer `request_unlock` → device `door_open/parcel_out/door_close` → order `completed`.
- 7 commit conventional (satu per task).
