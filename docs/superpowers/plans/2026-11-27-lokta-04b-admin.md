# LOKTA Plan 4b — Admin (backend, dashboard web, mode admin di app)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Operator LOKTA memantau dan mengelola jaringan loker:
1. ringkasan jaringan dan daftar stasiun live (online, baterai, panel surya, suhu, okupansi, anomali);
2. grid kompartemen per stasiun dengan detail order, durasi simpan, suhu, pintu, dan riwayat event;
3. remote unlock dan maintenance, selalu dengan alasan dan tercatat di audit log;
4. daftar anomali dan resolve, plus notifikasi untuk anomali kritis;
5. di web: CRUD stasiun dan kompartemen, kelola akun kurir dan perangkat, analitik 7 hari, audit log;
6. di app: mode admin ringkas (ringkasan, anomali + resolve, stasiun → kompartemen → unlock/maintenance).

**Architecture:**
- Semua bacaan admin yang menggabungkan tabel dan semua aksi admin lewat RPC `SECURITY DEFINER` dengan `_require_role(array['admin'])`. Aksi selalu menulis `audit_logs`. Bacaan satu tabel memakai RLS admin yang sudah ada (`compartment_events`, `audit_logs`).
- Tipe hasil RPC admin dan helper tampilan ada di `@lokta/shared` (`admin.ts`), dipakai web dan mobile.
- Web: aplikasi `apps/web` yang sama. Setelah login, role menentukan layar: `device` → simulator (tidak berubah), `admin` → `AdminApp`, role lain ditolak. Data admin lewat interface `AdminApi` (Supabase + fake), di-cache dengan TanStack Query dan di-invalidate oleh Realtime.
- Mobile: role `admin` mendapat grup rute `(app)/(admin)`. Data lewat metode admin baru di `LoktaApi`.
- Akun kurir/perangkat dibuat oleh RPC `admin_create_account` yang menulis `auth.users` + `auth.identities` di server (pola yang sama dengan `seed.sql`), sehingga tidak ada service key di klien.

**Tech Stack:** Postgres/Supabase (migration + pgTAP), React 19 + Vite + Tailwind v4 + vitest (web), `@tanstack/react-query` ^5.108.4 (baru di web, versi sama dengan mobile), Expo SDK 58 / Expo Router + jest-expo (mobile), `@lokta/shared`.

**Spec:** [`prd.md`](../../../prd.md) §6.4, §7.7 ADM-1..6 (ADM-7 sebagian), §8.3, NTF-2 (anomali admin), §11 keamanan · Roadmap: [`2026-11-26-lokta-roadmap.md`](2026-11-26-lokta-roadmap.md) (asumsi 3: web lengkap + admin ringkas di app) · Backend: `supabase/README.md`

## Global Constraints

- Semua RPC admin menolak non-admin dengan `forbidden` (P0001), dicabut dari `public, anon`, diberikan ke `authenticated`.
- Remote unlock dan maintenance **wajib alasan** (trim tidak kosong) → `reason_required`. Setiap aksi admin menulis satu baris `audit_logs (actor_id, action, target, reason)`. Nama aksi: `admin_unlock`, `set_maintenance`, `clear_maintenance`, `resolve_anomaly`, `create_station`, `update_station`, `add_compartments`, `create_account`, `disable_account`, `enable_account`.
- Maintenance hanya untuk kompartemen `available` (selain itu `compartment_in_use`). Mengakhiri maintenance hanya dari `maintenance` → `available` (selain itu `invalid_status`).
- Anomali kritis = `severity = 'high'`. Setiap insert anomali kritis memberi notifikasi `type = 'anomaly'` ke semua admin.
- Akun yang dibuat admin hanya role `courier` atau `device` (selain itu `invalid_role`). Perangkat wajib `station_id` yang ada (selain itu `invalid_station`), satu perangkat per stasiun (`station_has_device`). Password minimal 8 karakter (`weak_password`). Email terpakai → `email_taken`.
- Menonaktifkan akun = `auth.users.banned_until = 'infinity'` (login dan refresh token ditolak Supabase Auth). Hanya akun `courier`/`device` (selain itu `forbidden`).
- Okupansi = kompartemen `occupied` ÷ semua kompartemen **bukan** `maintenance`. Order aktif = status `awaiting_dropoff|in_transit|ready_for_pickup|overdue`.
- Analitik harian memakai zona waktu `Asia/Jakarta`, `p_days` 1..31 (selain itu `invalid_range`).
- Teks web Bahasa Indonesia di `apps/web/src/copy.ts`. Teks mobile Bahasa Indonesia + Inggris (kunci baru wajib di `en.ts`).
- Peta admin (Leaflet), prediksi okupansi, dan CO₂ (sisa ADM-7) ada di **Plan 5**. Hapus stasiun tidak didukung (data order historis); kompartemen dipensiunkan dengan maintenance.
- Setiap task diakhiri commit Conventional Commits dengan trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Remote unlock pada kompartemen berisi paket customer** → dialog menyebut kode order dan peringatan bahwa menutup pintu tanpa paket akan menyelesaikan order; tombol kirim baru aktif setelah alasan diisi. → Task 5 (web), Task 7 (mobile).
2. **Akun non-admin (customer, kurir, perangkat) memanggil RPC admin mana pun** → `forbidden`, tanpa audit log. → Task 1, 2, 3.
3. **Kurir dinonaktifkan** → tidak bisa login lagi (Supabase Auth menolak), dan aktif kembali bisa login. → Task 3 (integration test).
4. **Simulator berhenti** → stasiun menjadi offline dan anomali `offline` muncul di dashboard tanpa refresh; resolve di satu klien terlihat di klien lain. → Task 4/5 (realtime invalidation), Task 8 (browser).
5. **Tambah kompartemen ke stasiun yang nomornya bolong** (mis. 1–14, 16) → nomor baru mulai dari 17, tidak bentrok. → Task 3.

---

## File Structure

```
supabase/migrations/
  20261127000011_admin_read.sql          # admin_network_summary, admin_stations, admin_station_compartments, admin_anomalies, admin_daily_stats
  20261127000012_admin_actions.sql       # admin_set_maintenance, admin_resolve_anomaly, notifikasi anomali kritis, realtime anomalies
  20261127000013_admin_manage.sql        # admin_upsert_station, admin_add_compartments, admin_create_account, admin_set_account_active, admin_accounts
supabase/tests/database/14_admin_read.test.sql  15_admin_actions.test.sql  16_admin_manage.test.sql
packages/shared/src/admin.ts (+ admin.test.ts)   # tipe hasil RPC + compartmentTone, storedFor, ANOMALY_TYPE_LABEL
apps/web/src/
  App.tsx, copy.ts, components/LoginScreen.tsx   # routing per role
  device/{types,supabaseApi,fakeApi}.ts           # currentRole()
  admin/{types,supabaseApi,fakeApi}.ts            # AdminApi
  admin/AdminApp.tsx  useAdminRealtime.ts
  admin/pages/{Overview,Stations,StationDetail,Anomalies,StationForm,Accounts,Audit}Page.tsx
  admin/components/{CompartmentGrid,UnlockDialog,ReasonDialog}.tsx
apps/mobile/src/
  api/{types,supabaseApi,fakeApi}.ts              # metode admin
  app/(app)/_layout.tsx                           # admin diizinkan, device tetap ditolak
  app/(app)/(admin)/{_layout,overview,stations,admin-profile}.tsx
  app/(app)/admin-station/[id].tsx
```

---

### Task 1: RPC baca admin + tipe bersama

**Files:**
- Create: `supabase/migrations/20261127000011_admin_read.sql`, `supabase/tests/database/14_admin_read.test.sql`, `packages/shared/src/admin.ts`, `packages/shared/src/admin.test.ts`
- Modify: `packages/shared/src/index.ts` (export `./admin`), `packages/shared/src/database.types.ts` (`pnpm db:types`)

**Interfaces:**
- Produces (SQL, semua `_require_role(array['admin'])`):
  - `admin_network_summary() returns jsonb` → `{stations_total, stations_online, compartments_total, compartments_occupied, occupancy, active_orders, open_anomalies, open_critical}` (`occupancy` numeric 0..1, 2 desimal).
  - `admin_stations() returns table(id uuid, name text, type text, address text, lat float8, lng float8, is_online bool, battery_pct int, solar_watt int, last_heartbeat_at timestamptz, avg_temp_c numeric, compartments_total int, occupied int, available int, maintenance int, open_anomalies int)` urut `name`.
  - `admin_station_compartments(p_station uuid) returns table(id uuid, number int, size compartment_size, status compartment_status, door_state door_state, has_parcel bool, temperature_c numeric, order_id uuid, order_code text, order_status order_status, ready_at timestamptz, customer_name text)` — order = order aktif terbaru di kompartemen itu, urut `number`.
  - `admin_anomalies(p_open_only bool default true, p_station uuid default null) returns table(id uuid, station_id uuid, station_name text, compartment_number int, type anomaly_type, severity severity, note text, created_at timestamptz, resolved_at timestamptz, resolved_by_name text)` urut terbuka dulu, lalu `severity` high→low, lalu `created_at desc`, `limit 200`.
  - `admin_daily_stats(p_days int default 7) returns table(day date, orders int, dropoffs int, pickups int)` — satu baris per hari termasuk hari kosong (`generate_series`), hari ini terakhir. `orders` = order dengan `paid_at` hari itu, `dropoffs` = `order_events.status = 'ready_for_pickup'`, `pickups` = `order_events.status = 'picked_up'`.
- Produces (`@lokta/shared` `admin.ts`):
  - Tipe `AdminSummary`, `AdminStation`, `AdminCompartment`, `AdminAnomaly`, `AdminDailyStat` (kolom persis seperti di atas; timestamp `string`, numeric `number`).
  - `type CompartmentTone = 'available' | 'reserved' | 'occupied' | 'overdue' | 'open' | 'maintenance'`; `compartmentTone(c: Pick<AdminCompartment,'status'|'door_state'|'order_status'>): CompartmentTone` — urutan aturan: pintu `open` → `open`; `maintenance` → `maintenance`; `order_status = 'overdue'` → `overdue`; selain itu `status`.
  - `storedFor(readyAt: string | null, now: Date): { hours: number; minutes: number } | null`.
  - `ANOMALY_TYPE_LABEL: Record<AnomalyType, { id: string; en: string }>` untuk 8 nilai enum (`forced_open` "Pintu dibuka paksa"/"Door forced open", `sensor_error` "Sensor error", `offline` "Loker offline"/"Locker offline", `low_battery` "Baterai lemah"/"Low battery", `door_left_open` "Pintu tidak ditutup"/"Door left open", `overheat` "Suhu terlalu tinggi"/"Overheating", `compartment_broken` "Kompartemen rusak"/"Compartment broken", `parcel_too_big` "Paket tidak muat"/"Parcel too big").

- [ ] **Step 1: Write the failing tests**
  - pgTAP `14_admin_read.test.sql` (fixture stasiun sendiri: 4 kompartemen — 1 `occupied` berisi order `ready_for_pickup`, 1 `reserved`, 1 `available`, 1 `maintenance`; 2 anomali terbuka (`high`, `low`) + 1 resolved):
    - sebagai admin, `admin_stations()` baris fixture: `compartments_total = 4`, `occupied = 1`, `maintenance = 1`, `open_anomalies = 2`;
    - `admin_network_summary() ->> 'open_critical'` ≥ 1, dan `occupancy` = dihitung dari seluruh tabel dengan rumus Global Constraints (bandingkan ke query yang sama di test);
    - `admin_station_compartments(fixture)`: kompartemen `occupied` membawa `order_code` dan `customer_name`, kompartemen `available` `order_id is null`;
    - `admin_anomalies(true, fixture)` = 2 baris, baris pertama `severity = 'high'`; `admin_anomalies(false, fixture)` = 3;
    - `admin_daily_stats(7)` = 7 baris, hari terakhir = `(now() at time zone 'Asia/Jakarta')::date`; `admin_daily_stats(0)` → `invalid_range`;
    - sebagai customer, kurir, dan perangkat: setiap fungsi di atas → `forbidden`.
  - vitest `packages/shared/src/admin.test.ts`:
    - `compartmentTone({status:'occupied', door_state:'open', order_status:'ready_for_pickup'}) === 'open'`;
    - `compartmentTone({status:'occupied', door_state:'locked', order_status:'overdue'}) === 'overdue'`;
    - `compartmentTone({status:'maintenance', door_state:'locked', order_status:null}) === 'maintenance'`;
    - `storedFor('2026-11-27T01:00:00Z', new Date('2026-11-27T03:25:00Z'))` → `{hours:2, minutes:25}`; `storedFor(null, …)` → `null`;
    - `Object.keys(ANOMALY_TYPE_LABEL)` sama dengan enum `anomaly_type` di `database.types.ts` (`Constants.public.Enums.anomaly_type`).
- [ ] **Step 2: Run** `pnpm db:reset && pnpm db:test` dan `pnpm --filter @lokta/shared test` — Expected: FAIL (fungsi/berkas belum ada).
- [ ] **Step 3: Implement** migrasi + `admin.ts`, lalu `pnpm db:types`.
- [ ] **Step 4: Run** perintah yang sama — Expected: PASS (seluruh suite DB).
- [ ] **Step 5: Commit** — `feat(db): add admin network, station and anomaly views`

---

### Task 2: Aksi admin, notifikasi anomali kritis, realtime anomali

**Files:**
- Create: `supabase/migrations/20261127000012_admin_actions.sql`, `supabase/tests/database/15_admin_actions.test.sql`
- Modify: `supabase/README.md` (baris RPC admin + kode error), `packages/shared/src/database.types.ts`

**Interfaces:**
- Consumes: `admin_unlock(p_compartment uuid, p_reason text) returns uuid` (sudah ada, tidak diubah).
- Produces:
  - `admin_set_maintenance(p_compartment uuid, p_on boolean, p_reason text) returns compartment_status` (status baru).
  - `admin_resolve_anomaly(p_anomaly uuid, p_note text default null) returns void` — set `resolved_at = now()`, `resolved_by = admin`; sudah resolved → `already_resolved`; tidak ditemukan → `not_found`. Audit `resolve_anomaly` dengan `reason = p_note`.
  - Trigger `after insert on anomalies` → `_notify(admin, 'anomaly', 'Critical anomaly at ' || station.name, <label type> || coalesce(' — ' || note, ''), jsonb_build_object('anomaly_id', id, 'station_id', station_id))` untuk setiap profil `role = 'admin'`, hanya bila `severity = 'high'`.
  - `alter publication supabase_realtime add table public.anomalies`.
- [ ] **Step 1: Write the failing tests** (`15_admin_actions.test.sql`):
  - maintenance on: kompartemen `available` → `'maintenance'`, satu audit `set_maintenance` berisi alasan; kompartemen `reserved` → `compartment_in_use`; alasan `'  '` → `reason_required`;
  - maintenance off: dari `maintenance` → `'available'` + audit `clear_maintenance`; dari `available` → `invalid_status`;
  - resolve: anomali terbuka → `resolved_by` = admin, audit `resolve_anomaly`; resolve kedua → `already_resolved`;
  - anomali `high` baru → setiap admin (seed admin + admin fixture) mendapat 1 notifikasi `type = 'anomaly'` dengan `data ->> 'anomaly_id'`; anomali `low` → 0 notifikasi;
  - `mark_offline_stations()` pada stasiun fixture yang heartbeat-nya basi → admin mendapat notifikasi `anomaly`;
  - customer/kurir: `admin_set_maintenance`, `admin_resolve_anomaly` → `forbidden`, jumlah `audit_logs` tidak berubah;
  - `select count(*) from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'anomalies'` = 1.
- [ ] **Step 2: Run** `pnpm db:test` — Expected: FAIL.
- [ ] **Step 3: Implement** migrasi, `pnpm db:types`, perbarui `supabase/README.md` (kode baru: `compartment_in_use`, `already_resolved`, `not_found`, `invalid_range`).
- [ ] **Step 4: Run** `pnpm db:test` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(db): add admin maintenance, anomaly resolve and critical alerts`

---

### Task 3: Kelola stasiun, kompartemen, dan akun

**Files:**
- Create: `supabase/migrations/20261127000013_admin_manage.sql`, `supabase/tests/database/16_admin_manage.test.sql`, `apps/web/src/admin/accounts.integration.test.ts`
- Modify: `supabase/README.md`, `packages/shared/src/admin.ts` (`AdminAccount`), `packages/shared/src/database.types.ts`

**Interfaces:**
- Produces:
  - `admin_upsert_station(p_id uuid, p_name text, p_type text, p_address text, p_lat float8, p_lng float8) returns uuid` — `p_id null` → buat (audit `create_station`), selain itu ubah (audit `update_station`, id tidak ada → `not_found`). Nama kosong, `lat` di luar −90..90, `lng` di luar −180..180, atau `type` di luar check tabel → `invalid_station`.
  - `admin_add_compartments(p_station uuid, p_size compartment_size, p_count int) returns int` — nomor pertama yang dibuat = `max(number) + 1` (1 bila kosong); `p_count` 1..20 (selain itu `invalid_range`); audit `add_compartments` dengan target station id.
  - `admin_create_account(p_email text, p_password text, p_full_name text, p_phone text, p_role user_role, p_station uuid default null) returns uuid` — via helper internal `_create_auth_user(p_email, p_password, p_full_name, p_phone) returns uuid` (pola `pg_temp.demo_user` di `seed.sql`; email disimpan lowercase-trim; helper dicabut dari semua role klien). Aturan error di Global Constraints; role selain courier/device → `invalid_role`. Audit `create_account`, target = email.
  - `admin_set_account_active(p_user uuid, p_active boolean) returns void` — audit `disable_account`/`enable_account`.
  - `admin_accounts(p_role user_role) returns table(id uuid, full_name text, phone text, email text, role user_role, station_id uuid, station_name text, active bool, active_tasks int, delivered int)` — `active_tasks` = order kurir `awaiting_dropoff|in_transit`, `delivered` = order kurir yang pernah `ready_for_pickup` (ada event); untuk device keduanya 0. Urut `full_name`.
  - `@lokta/shared`: tipe `AdminAccount` (kolom di atas), `AdminStationInput = { id: string | null; name: string; type: string; address: string | null; lat: number; lng: number }`, `AdminAccountInput = { email; password; fullName; phone; role: 'courier' | 'device'; stationId: string | null }`.
- [ ] **Step 1: Write the failing tests**
  - pgTAP `16_admin_manage.test.sql`:
    - buat stasiun → baris ada + audit `create_station`; ubah nama → audit `update_station`; `lat = 91` → `invalid_station`; `type = 'mall'` → `invalid_station`;
    - stasiun dengan kompartemen 1..14 dan 16: `admin_add_compartments(st, 'M', 2)` → `17`, nomor 17 dan 18 berukuran M; `p_count = 0` → `invalid_range`;
    - `admin_create_account('Kurir.Baru@Test.local', 'rahasia123', 'Kurir Baru', '0812', 'courier')` → ada di `auth.users` dengan email `kurir.baru@test.local`, `encrypted_password = crypt('rahasia123', encrypted_password)`, `profiles.role = 'courier'`; ulang email yang sama → `email_taken`; password `'pendek'` → `weak_password`; role `admin` → `invalid_role`; device tanpa stasiun → `invalid_station`; device kedua untuk stasiun yang sama → `station_has_device`;
    - `admin_set_account_active(kurir, false)` → `auth.users.banned_until = 'infinity'`; `true` → `null`; untuk akun customer → `forbidden`;
    - `admin_accounts('courier')` memuat kurir seed dengan `delivered` ≥ 1 (seed: LKT000103/104/105 dibawa kurir seed) dan `active = true`;
    - customer/kurir memanggil setiap fungsi → `forbidden`; `_create_auth_user` tidak bisa dipanggil `authenticated` (`42501`).
  - vitest integration `apps/web/src/admin/accounts.integration.test.ts` (Supabase lokal, pola `src/device/supabaseApi.integration.test.ts`): admin seed membuat kurir dengan email unik → kurir itu `signInWithPassword` berhasil dan `profiles.role = 'courier'`; admin menonaktifkan → login gagal; mengaktifkan lagi → login berhasil.
- [ ] **Step 2: Run** `pnpm db:test` dan `pnpm --filter @lokta/web test:integration` — Expected: FAIL.
- [ ] **Step 3: Implement** migrasi, tipe shared, `pnpm db:types`, README.
- [ ] **Step 4: Run** perintah yang sama — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(db): let admins manage stations, compartments and accounts`

---

### Task 4: Shell admin web — login per role, Ringkasan, Stasiun

**Files:**
- Create: `apps/web/src/admin/{types,supabaseApi,fakeApi}.ts`, `apps/web/src/admin/AdminApp.tsx`, `apps/web/src/admin/useAdminRealtime.ts`, `apps/web/src/admin/pages/{OverviewPage,StationsPage}.tsx`
- Modify: `apps/web/src/App.tsx`, `apps/web/src/copy.ts`, `apps/web/src/components/LoginScreen.tsx`, `apps/web/src/device/{types,supabaseApi,fakeApi}.ts`, `apps/web/package.json` (`@tanstack/react-query` ^5.108.4)
- Test: `apps/web/src/admin/AdminApp.test.tsx`, `apps/web/src/admin/fakeApi.test.ts`, `apps/web/src/App.test.tsx` (tambah kasus role)

**Interfaces:**
- Consumes: RPC Task 1–3, tipe `@lokta/shared` admin.
- Produces:
  - `DeviceApi.currentRole(): Promise<UserRole | null>` (dari `profiles.role` user login; fake: properti `role`).
  - `interface AdminApi` di `admin/types.ts`:
    ```ts
    summary(): Promise<AdminSummary>;
    stations(): Promise<AdminStation[]>;
    dailyStats(days: number): Promise<AdminDailyStat[]>;
    stationCompartments(stationId: string): Promise<AdminCompartment[]>;
    compartmentEvents(compartmentId: string, limit?: number): Promise<{ id: number; type: string; created_at: string }[]>; // default 20, terbaru dulu
    anomalies(filter: { openOnly: boolean; stationId?: string }): Promise<AdminAnomaly[]>;
    unlock(compartmentId: string, reason: string): Promise<void>;
    setMaintenance(compartmentId: string, on: boolean, reason: string): Promise<void>;
    resolveAnomaly(anomalyId: string, note?: string): Promise<void>;
    upsertStation(input: AdminStationInput): Promise<string>;
    addCompartments(stationId: string, size: CompartmentSize, count: number): Promise<number>;
    accounts(role: 'courier' | 'device'): Promise<AdminAccount[]>;
    createAccount(input: AdminAccountInput): Promise<string>;
    setAccountActive(userId: string, active: boolean): Promise<void>;
    auditLog(limit?: number): Promise<{ id: number; actor_name: string | null; action: string; target: string | null; reason: string | null; created_at: string }[]>; // default 100
    /** Realtime: stations, compartments, anomalies, orders. */
    subscribe(onChange: (table: 'stations' | 'compartments' | 'anomalies' | 'orders') => void): () => void;
    ```
    Error RPC dilempar sebagai `AdminApiError(code)` (kelas di `admin/types.ts`, pola `DeviceApiError`).
  - `createSupabaseAdminApi(client: SupabaseClient<Database>): AdminApi`, `class FakeAdminApi implements AdminApi` dengan `calls` log, `failNext(method, code)`, dan `emit(table)` yang memicu subscriber. Fixture tetap (dipakai test Task 4–6):
    - stasiun A "MRT Fatmawati" online, baterai 92, panel surya 180, 6 kompartemen #1–#6 bersuhu 28, 29, 29, 29, 30, 29 (rata-rata 29,0): #1 `occupied` berisi `LKT000103` (`ready_for_pickup`, `ready_at` 2 j 25 m lalu), #2 `occupied` berisi order `overdue`, #3 `occupied` dengan pintu `open`, #4 `reserved`, #5 dan #6 `available`;
    - stasiun B "MRT Cipete Raya" offline, 6 kompartemen `available` suhu 28;
    - okupansi jaringan = 3 ÷ 12 = 25%;
    - 2 anomali terbuka di A (`offline` `high`, `parcel_too_big` `low`); 1 kurir "Budi Kurir" aktif; 1 audit `admin_unlock` beralasan "Uji coba".
  - `AdminApp({ api, onLogout }: { api: AdminApi; onLogout: () => void })` — sidebar: **Ringkasan**, **Stasiun**, **Anomali**, **Akun**, **Audit**, dan **Keluar**. Navigasi dengan state lokal (tanpa router).
  - `useAdminRealtime(api)` — `api.subscribe` → `queryClient.invalidateQueries` untuk key `['admin', <table>]` dan `['admin','summary']`.
  - Kunci query: `['admin','summary']`, `['admin','stations']`, `['admin','daily',days]`, `['admin','compartments',stationId]`, `['admin','anomalies',filter]`, `['admin','accounts',role]`, `['admin','audit']`.
  - `App`: setelah `signIn`, `currentRole()`: `admin` → `AdminApp` (di dalam `QueryClientProvider`), `device` → alur simulator yang ada, lainnya → `copy.login.notAllowed` = "Akun ini tidak bisa dipakai di sini" lalu `signOut`. Judul login menjadi `copy.login.title` = "Masuk ke LOKTA", label email `copy.login.email` = "Email".
- [ ] **Step 1: Write the failing tests**
  - `App.test.tsx`: role admin → heading "Ringkasan"; role device → simulator seperti sebelumnya; role customer → alert "Akun ini tidak bisa dipakai di sini" dan `signOut` dipanggil.
  - `AdminApp.test.tsx` (FakeAdminApi):
    - Ringkasan menampilkan kartu "Stasiun online" `1/2`, "Okupansi" `25%`, "Order aktif", "Anomali terbuka" `2`, dan 7 batang "Order per hari";
    - Stasiun: tabel memuat nama, status Online/Offline, baterai `92%`, panel surya `180 W`, suhu rata-rata `29,0 °C`, okupansi, anomali terbuka;
    - realtime: ubah `is_online` di fake lalu `api.emit('stations')` → baris berubah menjadi Offline tanpa interaksi.
  - `fakeApi.test.ts`: `setMaintenance` pada kompartemen `reserved` melempar `compartment_in_use`; `unlock` dengan alasan kosong melempar `reason_required` (fake meniru aturan server). Tambahan: `addCompartments` pada fixture A mengembalikan `7`, jadi pesan Task 6 menjadi "Loker #7–#8 ditambahkan".
- [ ] **Step 2: Run** `pnpm --filter @lokta/web test` — Expected: FAIL.
- [ ] **Step 3: Implement**. Angka memakai format `id-ID` (`29,0 °C`, `25%`).
- [ ] **Step 4: Run** `pnpm --filter @lokta/web test` dan `pnpm --filter @lokta/web typecheck` — Expected: PASS (termasuk test simulator lama).
- [ ] **Step 5: Commit** — `feat(web): add the admin dashboard shell with overview and stations`

---

### Task 5: Detail stasiun (grid, aksi) dan Anomali — web

**Files:**
- Create: `apps/web/src/admin/pages/{StationDetailPage,AnomaliesPage}.tsx`, `apps/web/src/admin/components/{CompartmentGrid,UnlockDialog,ReasonDialog}.tsx`
- Test: `apps/web/src/admin/StationDetail.test.tsx`, `apps/web/src/admin/Anomalies.test.tsx`

**Interfaces:**
- Consumes: `AdminApi` (Task 4), `compartmentTone`, `storedFor`, `ANOMALY_TYPE_LABEL` (Task 1).
- Produces:
  - `CompartmentGrid({ compartments, selectedId, onSelect })` — satu tombol per kompartemen, `aria-label` "Loker #N, <label tone>", warna per `CompartmentTone`: available abu, reserved kuning, occupied biru, overdue merah muda, open hijau, maintenance merah (sama dengan legenda SIM-2).
  - Panel detail kompartemen: ukuran, status, pintu, suhu, order (kode, status, "Tersimpan 2 j 25 m" dari `storedFor`), 20 event terakhir, tombol **Remote unlock** dan **Set maintenance** / **Akhiri maintenance**.
  - `UnlockDialog({ compartment, onConfirm(reason), onCancel })` — bila ada `order_code`: teks "Loker berisi paket <kode>. Bila pintu ditutup tanpa paket, order dianggap sudah diambil." Tombol **Buka loker** nonaktif sampai alasan (trim) tidak kosong.
  - `ReasonDialog({ title, onConfirm(reason), onCancel })` untuk maintenance.
  - Anomali: filter **Terbuka** / **Semua**, kolom waktu, stasiun, loker, jenis (`ANOMALY_TYPE_LABEL.id`), tingkat, catatan, status; tombol **Selesaikan** membuka catatan opsional. Kritis (`high`) ditandai merah.
- [ ] **Step 1: Write the failing tests**
  - grid: #3 (pintu terbuka) → `aria-label` "Loker #3, Pintu terbuka", #2 → "Loker #2, Lewat batas simpan"; klik kompartemen berisi order → panel menampilkan kode order dan "Tersimpan";
  - remote unlock pada kompartemen berisi `LKT…` → dialog menampilkan peringatan dengan kode; tombol "Buka loker" `disabled` sampai alasan diisi; kirim → `api.calls` berisi `unlock(id, 'Pelanggan terkunci')`;
  - maintenance pada kompartemen `reserved` → pesan "Loker sedang dipakai order" (dari `compartment_in_use`); pada `available` dengan alasan → `setMaintenance(id, true, alasan)` lalu tombol menjadi "Akhiri maintenance";
  - Anomali: default 2 baris terbuka, kritis diberi label "Kritis"; **Selesaikan** dengan catatan → `resolveAnomaly(id, 'Sudah dicek')` dan baris hilang dari filter Terbuka; filter Semua menampilkan baris itu dengan status "Selesai".
- [ ] **Step 2: Run** `pnpm --filter @lokta/web test` — Expected: FAIL.
- [ ] **Step 3: Implement**. Kode error → teks di `copy.ts` (`reason_required`, `compartment_in_use`, `invalid_status`, `already_resolved`, default "Gagal menyimpan, coba lagi").
- [ ] **Step 4: Run** `pnpm --filter @lokta/web test` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(web): add admin station detail with remote unlock and anomalies`

---

### Task 6: Kelola stasiun, akun, dan audit log — web

**Files:**
- Create: `apps/web/src/admin/pages/{StationFormPage,AccountsPage,AuditPage}.tsx`
- Modify: `apps/web/src/admin/pages/StationsPage.tsx` (tombol **Tambah stasiun**, **Ubah**), `StationDetailPage.tsx` (tombol **Tambah kompartemen**)
- Test: `apps/web/src/admin/Manage.test.tsx`

**Interfaces:**
- Consumes: `AdminApi.upsertStation/addCompartments/accounts/createAccount/setAccountActive/auditLog` (Task 4).
- Produces:
  - Form stasiun: nama, jenis (select 6 nilai check tabel: `mrt, krl, lrt, apartment, office, campus`), alamat, lat, lng. Validasi klien sama dengan server; `invalid_station` → "Data stasiun tidak valid".
  - Tambah kompartemen: ukuran S/M/L, jumlah 1..20 → pesan "Loker #<n>–#<n+count−1> ditambahkan" dari nilai balik `addCompartments`.
  - Akun: tab **Kurir** / **Perangkat**; tabel nama, email, telepon, (stasiun untuk perangkat), tugas aktif, terkirim, status Aktif/Nonaktif, tombol **Nonaktifkan**/**Aktifkan** (konfirmasi: "Kurir ini tidak bisa login lagi. Paket yang sedang dibawa tetap atas namanya."). Form **Tambah akun**: email, password (min 8), nama, telepon, role, stasiun (wajib untuk perangkat; hanya stasiun tanpa perangkat).
  - Audit: tabel 100 terbaru — waktu, admin, aksi (label Indonesia), target, alasan.
- [ ] **Step 1: Write the failing tests**
  - tambah stasiun valid → `upsertStation({id:null,…})` lalu muncul di daftar; lat `91` → pesan validasi, tanpa panggilan API;
  - tambah 2 kompartemen M di MRT Fatmawati → `addCompartments(st,'M',2)` dan pesan "Loker #7–#8 ditambahkan";
  - buat kurir → `createAccount` dengan role courier; `email_taken` → "Email sudah dipakai"; password 7 karakter → pesan, tanpa panggilan;
  - nonaktifkan kurir → dialog konfirmasi → `setAccountActive(id,false)` → status "Nonaktif";
  - Audit menampilkan aksi "Remote unlock" beserta alasan "Uji coba".
- [ ] **Step 2: Run** `pnpm --filter @lokta/web test` — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** `pnpm --filter @lokta/web test` dan typecheck — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(web): let admins manage stations, accounts and read the audit log`

---

### Task 7: Mode admin di app mobile

**Files:**
- Modify: `apps/mobile/src/api/{types,supabaseApi,fakeApi,errors}.ts`, `apps/mobile/src/app/(app)/_layout.tsx`, `apps/mobile/src/lib/realtime.ts`, `apps/mobile/src/i18n/{id,en}.ts`
- Create: `apps/mobile/src/app/(app)/(admin)/{_layout,overview,stations,admin-profile}.tsx`, `apps/mobile/src/app/(app)/admin-station/[id].tsx`
- Test: `apps/mobile/__tests__/admin.test.tsx`; ubah `__tests__/courier-roles.test.tsx` (admin tidak lagi ditolak)

**Interfaces:**
- Consumes: RPC Task 1–2, tipe shared admin.
- Produces:
  - `FakeLoktaApi` admin: tiap stasiun punya 16 kompartemen (#1–8 S, #9–13 M, #14–16 L, sama dengan seed); kompartemen yang dipakai order fake diberi status dari order itu (`ready_for_pickup|overdue` → `occupied`, `awaiting_dropoff|in_transit` → `reserved`), sisanya `available`; anomali fake: 1 `offline` `high` terbuka di MRT Fatmawati.
  - `LoktaApi`: `adminSummary(): Promise<AdminSummary>`, `adminStations(): Promise<AdminStation[]>`, `adminStationCompartments(stationId): Promise<AdminCompartment[]>`, `adminAnomalies(openOnly: boolean): Promise<AdminAnomaly[]>`, `adminUnlock(compartmentId, reason): Promise<void>`, `adminSetMaintenance(compartmentId, on, reason): Promise<void>`, `adminResolveAnomaly(id, note?): Promise<void>`. `FakeLoktaApi` mengimplementasikan semuanya dengan aturan error yang sama.
  - Gerbang role: `home = { customer: '/', courier: '/tasks', admin: '/overview' }[role]`, dan **setiap** `Stack.Protected` memakai `redirectTo={home}` (bukan nilai tetap; dengan tiga role, nilai tetap bisa saling mengalihkan tanpa henti). Grup admin: `guard={role === 'admin'}` membungkus `(admin)` dan `admin-station/[id]`; customer/kurir yang membuka rute admin dialihkan ke beranda masing-masing; `device` tetap ditolak. Teks `app.role_refused_hint` diganti: "Akun perangkat memakai simulator loker."
  - Tab admin: **Ringkasan** (`overview`: 4 kartu ADM-1 + anomali terbuka dengan **Selesaikan**), **Stasiun** (`stations`: daftar dengan online/baterai/okupansi → `admin-station/[id]`), **Profil** (`admin-profile`: nama, bahasa, Keluar).
  - `admin-station/[id]`: grid kompartemen (warna `compartmentTone`), ketuk → detail + **Remote unlock** (alasan wajib, peringatan bila berisi order) dan **Set/Akhiri maintenance**.
  - Realtime: `useUserRealtime` sudah meng-invalidate `notifications`; tambahkan invalidasi `['admin']` saat notifikasi `type = 'anomaly'` masuk.
  - Kode error baru di `errors.ts` + i18n: `reason_required`, `compartment_in_use`, `already_resolved`.
- [ ] **Step 1: Write the failing tests** (`admin.test.tsx`, FakeLoktaApi `profile.role = 'admin'`):
  - admin mendarat di `/overview` dengan kartu "Anomali terbuka" dan tab "Stasiun"; tidak ada tombol "Kirim Paket" dan tidak ada "Tugas";
  - **Selesaikan** pada anomali → `adminResolveAnomaly` dipanggil dan anomali hilang dari daftar;
  - Stasiun → MRT Fatmawati → ketuk "Loker #1" (berisi `LKT000103`) → **Remote unlock** → peringatan memuat `LKT000103`; tombol kirim nonaktif sampai alasan diisi; kirim → `adminUnlock(id, alasan)`;
  - maintenance pada kompartemen `reserved` → teks `errors.compartment_in_use`;
  - customer membuka `/overview` → dialihkan ke beranda customer; admin membuka `/maps` (rute customer) atau `/tasks` (rute kurir) → berakhir di `/overview` tanpa loop; akun `device` → "Akun ini tidak bisa dipakai di aplikasi".
- [ ] **Step 2: Run** `pnpm --filter @lokta/mobile test` — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** `pnpm --filter @lokta/mobile test` dan `pnpm --filter @lokta/mobile typecheck` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add a compact admin mode`

---

### Task 8: Dokumentasi dan verifikasi browser

**Files:**
- Modify: `apps/web/README.md` (bagian "Dashboard admin" + akun `admin@lokta.test`), `apps/mobile/README.md` (mode admin), `supabase/README.md` (tabel RPC admin lengkap), `docs/superpowers/plans/2026-11-26-lokta-roadmap.md` (catat sisa ADM-7 ke Plan 5)

**Interfaces:** —

- [ ] **Step 1: Jalankan semua** — `pnpm test`, `pnpm --filter @lokta/web typecheck`, `pnpm --filter @lokta/mobile typecheck`, `pnpm --filter @lokta/mobile export:check`, `pnpm db:reset && pnpm db:test`, integration mobile lalu web · Expected: semua hijau.
- [ ] **Step 2: Verifikasi di browser** (simulator `device-1`, dashboard web `admin@lokta.test` di tab lain, app web `admin@lokta.test`):
  1. Ringkasan dan Stasiun menampilkan MRT Fatmawati online, baterai dan panel surya dari heartbeat simulator;
  2. detail MRT Fatmawati → Loker #1 (berisi `LKT000103`) → Remote unlock dengan alasan → pintu #1 terbuka di simulator ("Dibuka oleh operator"), audit log memuat aksi beserta alasan;
  3. set maintenance pada loker kosong → warna merah di grid dashboard dan di simulator;
  4. keluar dari simulator (stop heartbeat) → setelah ±1 menit (cron) MRT Fatmawati Offline dan anomali `offline` kritis muncul di dashboard tanpa refresh, dan notifikasi anomali muncul di app admin;
  5. selesaikan anomali di app → hilang dari daftar Terbuka di dashboard web tanpa refresh;
  6. buat kurir baru di Akun → login di app sebagai kurir baru berhasil; nonaktifkan → login ditolak.
- [ ] **Step 3: Commit** — `docs: describe the admin dashboard and admin mode`

---

## Definition of Done (Plan 4b)

- `pnpm test`, `pnpm db:test`, typecheck web + mobile, export mobile, serta integration mobile/web hijau.
- Demo browser Task 8 Step 2 berjalan seluruhnya.
- 8 commit conventional (satu per task). Plan 5 (Polish) melanjutkan: peta admin, prediksi okupansi + CO₂ (ADM-7), panel anomali simulator (SIM-7..9), live tracking, Mock E-commerce.
