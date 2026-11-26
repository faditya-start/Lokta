# LOKTA Plan 4a — Mode Kurir (backend + app mobile)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kurir memakai app LOKTA yang sama dengan customer, tetapi melihat mode kurir:
1. melihat daftar tugas drop-off per stasiun;
2. menandai paket sudah diambil dari penjual (status `in_transit`, customer diberi tahu);
3. di stasiun, memindai QR kiosk sekali, lalu membuka loker untuk tiap paketnya berurutan dan menaruh paket;
4. melaporkan kompartemen rusak atau paket tidak muat, dengan realokasi otomatis;
5. melihat riwayat tugas.

**Architecture:**
- Backend mendapat dua RPC kurir: `courier_pickup` (ambil dari penjual → `in_transit`) dan `courier_report_problem` (realokasi kompartemen + catat anomali). Pembukaan loker tetap memakai `request_unlock` Mode 1 yang sudah ada.
- Di app, setelah login, `role` profil menentukan grup rute: customer ke `(app)/(tabs)`, kurir ke `(app)/(courier)`. Akun admin dan device ditolak dengan pesan.
- Pemindai kiosk (kamera + kode manual) dari layar Scan customer diekstrak menjadi komponen bersama `KioskCodeScanner`, lalu dipakai ulang di sesi stasiun kurir.
- Semua data lewat `LoktaApi` (metode kurir baru + `FakeLoktaApi`).

**Tech Stack:** Postgres/Supabase (migration + pgTAP), Expo SDK 58 / Expo Router, TanStack Query, jest-expo + RNTL v14, `@lokta/shared`.

**Spec:** [`prd.md`](../../../prd.md) §6.1 langkah 4, §6.3 Mode 1 (kurir), §7.6 KUR-1..4 dan KUR-6 · Roadmap: [`2026-11-26-lokta-roadmap.md`](2026-11-26-lokta-roadmap.md) · Backend: `supabase/README.md` · App: `apps/mobile/README.md`

## Global Constraints

- Kurir hanya memakai **Mode 1** (memindai QR kiosk atau kode manual 6 karakter). Order yang bisa dibuka kurir: `awaiting_dropoff|in_transit`, milik kurir itu atau belum diklaim (aturan `request_unlock` yang ada, tidak diubah).
- `courier_pickup` hanya untuk order `awaiting_dropoff`. Order diklaim (`courier_id`) dan pindah ke `in_transit`. Order yang sudah diklaim kurir lain → `order_taken`.
- Realokasi (`courier_report_problem`):
  - `compartment_broken` → kompartemen lama `maintenance` + anomali `compartment_broken`; cari kompartemen lain berukuran sama.
  - `parcel_too_big` → cari ukuran berikutnya (S→M→L) di stasiun yang sama. Kompartemen lama kembali `available`, anomali `parcel_too_big` (severity `low`).
  - Tidak ada kompartemen pengganti → `no_compartment_available` dan order tidak berubah (anomali tetap tercatat).
  - Selisih harga ukuran **tidak ditagihkan** ke customer.
- Teks UI Bahasa Indonesia + Inggris (kunci baru wajib ada di `en.ts`, typecheck memaksa).
- Navigasi ke stasiun membuka Google Maps lewat `Linking.openURL('https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>')`.
- GPS kurir (KUR-5) dan live tracking ada di **Plan 5**.
- Setiap task diakhiri commit Conventional Commits dengan trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Dua kurir mengambil order yang sama bersamaan** → yang kedua `order_taken`. Order tetap milik kurir pertama dan tidak ada event ganda. → Task 1.
2. **QR kiosk berganti saat kurir sedang membuka paket kedua** → `qr_expired`. App meminta pindai ulang **tanpa** kehilangan daftar paket dan status yang sudah selesai. → Task 6.
3. **Paket tidak muat dan tidak ada ukuran lebih besar yang kosong** → pesan jelas, order dan kompartemen lama tidak berubah, anomali tercatat. → Task 2.
4. **Customer login → tidak pernah melihat layar kurir, dan sebaliknya.** Admin dan device di app → pesan "Akun ini tidak bisa dipakai di aplikasi", lalu keluar. → Task 4.
5. **Kurir menekan "Buka loker" dua kali** → satu `request_unlock`. → Task 6.

---

## File Structure

```
supabase/migrations/20261127000006_courier.sql        # courier_pickup, courier_report_problem, enum anomali baru
supabase/tests/database/11_courier.test.sql
apps/mobile/src/
  api/{types,supabaseApi,fakeApi}.ts                  # metode kurir
  features/scan/KioskCodeScanner.tsx                  # kamera + kode manual, dipakai customer & kurir
  features/courier/{groupTasks.ts,useStationSession.ts}
  app/(app)/_layout.tsx                               # gerbang role
  app/(app)/(courier)/_layout.tsx                     # tab kurir: Tugas, Riwayat, Profil
  app/(app)/(courier)/tasks.tsx  history.tsx  courier-profile.tsx
  app/(app)/courier-station/[id].tsx                  # sesi stasiun
  app/(app)/(tabs)/scan.tsx                           # memakai KioskCodeScanner
apps/mobile/__tests__/{courier-tasks,courier-station,courier-roles}.test.tsx, groupTasks.test.ts
```

---

### Task 1: `courier_pickup` — ambil dari penjual

**Files:**
- Create: `supabase/migrations/20261127000006_courier.sql` (bagian pickup)
- Test: `supabase/tests/database/11_courier.test.sql`

**Interfaces:**
- Produces `courier_pickup(p_order uuid) returns public.orders`:
  - role kurir saja (`forbidden`);
  - status harus `awaiting_dropoff` (`invalid_status`);
  - `courier_id` null atau sama dengan pemanggil, selain itu `order_taken`;
  - mengunci baris order (`for update`);
  - set `courier_id` dan `status='in_transit'`;
  - event `in_transit` "Picked up by courier";
  - notifikasi customer `type='in_transit'`, title `"Your package is on the way"`, body `"Order <code> is heading to <station>"`.
- Kode error baru: `order_taken`.

- [ ] **Step 1: Write the failing test** — `11_courier.test.sql` (fixture: stasiun X dengan kompartemen #1 S `reserved`, #2 M `available`, #3 L `available`, #4 S `available`; customer A; kurir K1, K2; order A `awaiting_dropoff` di #1):
```sql
-- K1
select is((public.courier_pickup(<o>)).status, 'in_transit'::order_status, 'courier picks up from the seller');
select is((select courier_id from orders where id = <o>), <K1>, 'order claimed by K1');
select is((select count(*)::int from notifications where user_id = <A> and type = 'in_transit'), 1, 'customer told the parcel is on the way');
select throws_ok(<courier_pickup(o) as K1 again>, 'P0001', 'invalid_status', 'cannot pick up twice');
-- K2 on another awaiting order already claimed by K1 (as postgres: courier_id = K1, status awaiting_dropoff)
select throws_ok(<courier_pickup(o2) as K2>, 'P0001', 'order_taken', 'another courier''s order is refused');
-- customer
select throws_ok(<courier_pickup(o3) as A>, 'P0001', 'forbidden', 'customers cannot pick up');
```
- [ ] **Step 2: Run** — `pnpm db:test` · Expected: FAIL (`courier_pickup` tidak ada).
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — `pnpm db:reset && pnpm db:test` · Expected: PASS.
- [ ] **Step 5: Commit** — `feat(db): let couriers pick up parcels from the seller`

---

### Task 2: `courier_report_problem` — realokasi kompartemen

**Files:**
- Modify: `supabase/migrations/20261127000006_courier.sql` (bagian report; satu migration untuk plan ini)
- Test: `supabase/tests/database/11_courier.test.sql` (tambah kasus)

**Interfaces:**
- `alter type anomaly_type add value 'compartment_broken'`, `'parcel_too_big'`.
- Produces `courier_report_problem(p_order uuid, p_kind text, p_note text default null) returns jsonb`:
  - `p_kind in ('compartment_broken','parcel_too_big')`, selain itu `invalid_kind`;
  - pemanggil kurir pemilik order, atau order belum diklaim (diklaim saat itu juga);
  - status `awaiting_dropoff|in_transit`, selain itu `invalid_status`;
  - kompartemen pengganti diambil dengan `for update skip locked`, urut `number`. Ukuran pengganti mengikuti Global Constraints;
  - sukses: order pindah ke kompartemen baru (baru `reserved`, lama sesuai jenis masalah) dan `orders.size` ikut ukuran baru. Ada event "Locker changed to #<n>" dan anomali. Hasil: `{"status":"moved","compartment_number":int,"size":"M","previous_number":int}`;
  - tidak ada pengganti: **tidak raise** (raise akan membatalkan pencatatan anomali, pola yang sama dengan `verify_pin`). Anomali dan status kompartemen rusak tetap disimpan, order tetap di kompartemen lama, hasil `{"status":"no_replacement"}`.

- [ ] **Step 1: Write the failing tests** (lanjutan fixture Task 1, order milik K1 di #1 S):
```sql
select is((public.courier_report_problem(<o>, 'parcel_too_big')) ->> 'size', 'M', 'too big → next size up');
select is((select c.number from orders o join compartments c on c.id = o.compartment_id where o.id = <o>), 2, 'moved to #2');
select is((select status from compartments where number = 1 and station_id = <X>), 'available'::compartment_status, 'old compartment freed');
-- the order is now in #2 (the only M): reporting it broken finds no other M
select is((public.courier_report_problem(<o>, 'compartment_broken')) ->> 'status', 'no_replacement', 'no other M free → order unchanged');
select is((select c.number from orders o join compartments c on c.id = o.compartment_id where o.id = <o>), 2, 'still #2');
select is((select status from compartments where number = 2 and station_id = <X>), 'maintenance'::compartment_status, 'broken compartment taken out of service');
select is((select count(*)::int from anomalies where station_id = <X> and type = 'compartment_broken'), 1, 'anomaly recorded even without a replacement');
select throws_ok(<report(o, 'bad_kind')>, 'P0001', 'invalid_kind', 'unknown problem kind');
```
Catatan: kompartemen yang rusak tetap `maintenance` walau tidak ada pengganti, karena memang rusak. Order tetap menunjuk ke kompartemen itu, dan kurir menghubungi operator (admin, Plan 4b).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; perbarui `supabase/README.md` (RPC kurir + kode `order_taken`, `invalid_kind`).
- [ ] **Step 4: Run** — `pnpm db:reset && pnpm db:test && pnpm db:types` · Expected: PASS; tipe berisi kedua RPC.
- [ ] **Step 5: Commit** — `feat(db): reassign a compartment when a courier reports a problem`

---

### Task 3: `LoktaApi` — metode kurir

**Files:**
- Modify: `apps/mobile/src/api/{types,supabaseApi,fakeApi}.ts`, `src/api/errors.ts`, `src/i18n/{id,en}.ts` (kode error baru)
- Test: `apps/mobile/__tests__/api/fakeApi.test.ts`, `__tests__/api/supabaseApi.integration.test.ts`

**Interfaces:**
- Produces:
  - `type CourierTask = OrderSummary & { station: { id: string; name: string; lat: number; lng: number }; courier_id: string | null }`
  - `type ProblemKind = 'compartment_broken' | 'parcel_too_big'`
  - `type ProblemResult = { status: 'moved'; compartment_number: number; size: CompartmentSize; previous_number: number } | { status: 'no_replacement' }`
  - `LoktaApi.courierTasks(): Promise<CourierTask[]>`: order `awaiting_dropoff|in_transit` yang terlihat kurir (RLS: miliknya + belum diklaim), urut `created_at`.
  - `LoktaApi.courierHistory(): Promise<OrderSummary[]>`: order `courier_id = me` berstatus `ready_for_pickup|overdue|picked_up|completed`, terbaru dulu, maksimal 50.
  - `LoktaApi.courierPickup(orderId): Promise<void>`
  - `LoktaApi.reportProblem(orderId, kind, note?): Promise<ProblemResult>`
  - `FakeLoktaApi`: `courierId`, role yang bisa diubah (`profile.role = 'courier'`), dan perilaku kedua RPC (termasuk `order_taken`).
  - `errorMessage`: `order_taken` → "Paket ini sudah diambil kurir lain"; `invalid_kind` → teks umum.
- [ ] **Step 1: Write the failing tests**:
  - fake: `courierPickup` dua kali → `invalid_status`; order milik kurir lain → `order_taken`; `reportProblem('parcel_too_big')` pada S → `size: 'M'`;
  - integration (seed, `courier@lokta.test`): `courierTasks()` memuat `LKT000101` (Fatmawati) dengan `station.lat`; `courierPickup` → `listOrders` customer menampilkan `in_transit`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** (select kolom eksplisit + embed `station:stations(id, name, lat, lng)`).
- [ ] **Step 4: Run** — unit + `pnpm db:reset && pnpm --filter @lokta/mobile test:integration` · Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add courier methods to LoktaApi`

---

### Task 4: Gerbang role dan shell kurir

**Files:**
- Modify: `apps/mobile/src/app/(app)/_layout.tsx`
- Create: `src/app/(app)/(courier)/_layout.tsx`, `tasks.tsx` (sementara: judul), `history.tsx` (sementara), `courier-profile.tsx`, `src/components/ProfileMenu.tsx` (diekstrak dari profil customer: bahasa + keluar)
- Test: `apps/mobile/__tests__/courier-roles.test.tsx`

**Interfaces:**
- `(app)/_layout.tsx`:
  - memuat profil;
  - selama memuat tampilkan spinner;
  - `Stack.Protected guard={role === 'customer'}` membungkus `(tabs)` dan layar customer, `guard={role === 'courier'}` membungkus `(courier)` dan `courier-station/[id]`;
  - role lain → layar "Akun ini tidak bisa dipakai di aplikasi" + tombol Keluar.
- Tab kurir: **Tugas**, **Riwayat**, **Profil**.
- [ ] **Step 1: Write the failing tests**:
  - kurir masuk → tab "Tugas" tampil dan "Kirim Paket" tidak ada;
  - customer → Home customer, tidak ada tab "Tugas";
  - kurir membuka `/` → diarahkan ke Tugas;
  - customer membuka `/tasks` → diarahkan ke Home;
  - role `admin` → pesan "Akun ini tidak bisa dipakai di aplikasi" lalu Keluar → login.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — semua test mobile hijau (layar customer tidak berubah).
- [ ] **Step 5: Commit** — `feat(mobile): route couriers to their own mode by role`

---

### Task 5: Daftar tugas per stasiun dan ambil dari penjual

**Files:**
- Create: `src/features/courier/groupTasks.ts`; Modify: `src/app/(app)/(courier)/tasks.tsx`
- Test: `apps/mobile/__tests__/groupTasks.test.ts`, `__tests__/courier-tasks.test.tsx`

**Interfaces:**
- `groupTasksByStation(tasks: CourierTask[]): { station: CourierTask['station']; tasks: CourierTask[]; sizes: Record<CompartmentSize, number> }[]`: urut nama stasiun, dengan tugas `in_transit` di atas `awaiting_dropoff`.
- Layar **Tugas**:
  - kartu per stasiun: nama, jumlah paket, ringkasan ukuran ("2 S · 1 M"), tombol **Navigasi** (`Linking.openURL` Google Maps) dan **Mulai di stasiun** → `/courier-station/<id>`;
  - di dalam kartu, tiap paket menampilkan resi/kode, ukuran, nomor loker, dan status;
  - paket `awaiting_dropoff` punya tombol **Sudah diambil dari penjual** (`courierPickup`); `order_taken` → pesan dan daftar dimuat ulang.
- [ ] **Step 1: Write the failing tests**:
  - `groupTasksByStation` mengelompokkan 3 tugas di 2 stasiun dengan ringkasan ukuran yang benar;
  - layar: Fatmawati menampilkan `LKT000101`; tekan "Sudah diambil dari penjual" → status menjadi "Dalam perjalanan";
  - "Navigasi" memanggil `Linking.openURL` dengan URL berisi `destination=-6.29245,106.79295`;
  - order diambil kurir lain (`failNext('courierPickup','order_taken')`) → "Paket ini sudah diambil kurir lain".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): show courier tasks per station and pickups`

---

### Task 6: Sesi stasiun — pindai sekali, drop beberapa paket

**Files:**
- Create: `src/features/scan/KioskCodeScanner.tsx` (diekstrak dari `(tabs)/scan.tsx`: kamera, senter, debounce, kode manual, izin kamera), `src/features/courier/useStationSession.ts`, `src/app/(app)/courier-station/[id].tsx`
- Modify: `src/app/(app)/(tabs)/scan.tsx` (memakai `KioskCodeScanner`; test customer tetap hijau)
- Test: `apps/mobile/__tests__/courier-station.test.tsx`

**Interfaces:**
- `KioskCodeScanner({ onStationCode(stationId: string, code: string), onAccessQr?(), onUnknown?(), manualStationId?: string | null })`: QR stasiun memanggil `onStationCode`. Kode manual memanggil `onStationCode(manualStationId, CODE)`.
- `useStationSession(stationId)` mengembalikan `{ code, setCode, tasks, statusOf(orderId), open(orderId), needsRescan }`:
  - `code` disimpan dari pindaian terakhir. Pindaian QR **stasiun lain** ditolak dengan pesan "QR ini milik stasiun lain";
  - `open(orderId)` memanggil `requestUnlock(stationId, code, orderId)` sekali walau ditekan berulang (ref in-flight). `qr_expired` membuat `needsRescan = true` tanpa mengosongkan daftar;
  - status per order: `idle | opening | open | done` (`done` saat order menjadi `ready_for_pickup`, lewat realtime/invalidasi);
  - `reportProblem` → bila `moved`, nomor loker diperbarui dan tombol "Buka loker #<baru>" muncul; bila `no_replacement`, tampil "Tidak ada loker pengganti — hubungi operator".
- Layar **sesi stasiun**:
  - nama stasiun;
  - sebelum ada kode: `KioskCodeScanner`;
  - sesudahnya: daftar paket kurir di stasiun ini, tiap baris dengan tombol **Buka loker #N** lalu "Masukkan paket dan tutup pintu", lalu ✓ "Paket tersimpan";
  - tombol **Laporkan masalah** per paket (pilihan: Kompartemen rusak / Paket tidak muat);
  - banner `needsRescan` "Kode kiosk sudah berganti — pindai ulang" dengan scanner di bawahnya;
  - ringkasan "2 dari 3 paket tersimpan".
- [ ] **Step 1: Write the failing tests** (mock `expo-camera` seperti `scan.test.tsx`):
  - pindai QR kiosk Fatmawati → daftar 2 paket kurir di Fatmawati; tekan "Buka loker #9" → `requestUnlock(st, nonce, o1)`;
  - fake menandai `ready_for_pickup` + `emitOrderChange` → "Paket tersimpan" dan ringkasan "1 dari 2";
  - paket kedua `failNext('requestUnlock','qr_expired')` → banner pindai ulang dan paket pertama tetap "Paket tersimpan"; pindai lagi → buka berhasil;
  - QR stasiun lain → "QR ini milik stasiun lain", tanpa panggilan API;
  - tekan "Buka loker" dua kali → satu `requestUnlock`;
  - Laporkan "Paket tidak muat" → "Buka loker #13" (nomor baru); `no_replacement` → pesan hubungi operator;
  - regresi: semua test `scan.test.tsx` customer tetap lulus.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS (seluruh suite mobile).
- [ ] **Step 5: Commit** — `feat(mobile): courier station session for multi-parcel drop-off`

---

### Task 7: Riwayat dan profil kurir, README, verifikasi browser

**Files:**
- Modify: `src/app/(app)/(courier)/history.tsx`, `courier-profile.tsx`, `apps/mobile/README.md`
- Test: `apps/mobile/__tests__/courier-tasks.test.tsx` (tambah riwayat)

**Interfaces:**
- **Riwayat**: daftar dari `courierHistory()` (kode, stasiun, nomor loker, tanggal ditaruh, status); kosong → "Belum ada tugas selesai".
- **Profil kurir**: nama, telepon, bahasa, Keluar (`ProfileMenu`).
- README: bagian "Mode kurir" + skrip demo (login `courier@lokta.test` → Tugas → Sudah diambil dari penjual → Mulai di stasiun → pindai/tempel kode kiosk dari simulator → Buka loker → di simulator Masukkan paket + Tutup pintu → app ✓ → customer menerima "siap diambil").
- [ ] **Step 1: Test** — riwayat menampilkan order kurir yang sudah `ready_for_pickup`; kosong menampilkan pesan.
- [ ] **Step 2: Run** — Expected: FAIL → implement → PASS.
- [ ] **Step 3: Jalankan semua** — `pnpm test`, typecheck mobile, `export:check`, `pnpm db:reset && pnpm db:test`, integration mobile dan web · Expected: hijau.
- [ ] **Step 4: Verifikasi di browser** (Expo web + simulator device-1):
  1. login kurir → Tugas menampilkan `LKT000101` di MRT Fatmawati → "Sudah diambil dari penjual" → status Dalam perjalanan;
  2. Mulai di stasiun → tempel kode manual dari kiosk simulator → Buka loker #9 → di simulator Masukkan paket + Tutup pintu → app menampilkan ✓ tanpa refresh;
  3. login customer (tab lain atau setelah keluar) → order `LKT000101` Siap diambil.
- [ ] **Step 5: Commit** — `feat(mobile): courier history and profile, with demo guide`

---

## Definition of Done (Plan 4a)

- `pnpm test`, `pnpm db:test`, typecheck dan export mobile, serta integration mobile/web hijau.
- Demo browser kurir → simulator → customer berjalan seperti Task 7 Step 4.
- 7 commit conventional (satu per task). Plan 4b (Admin: dashboard web + admin ringkas di app, anomali, remote unlock, CRUD) memakai anomali dan kode dari plan ini.
