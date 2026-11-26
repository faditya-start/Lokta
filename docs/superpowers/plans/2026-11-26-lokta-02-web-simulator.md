# LOKTA Plan 2 — Web Locker Simulator

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi web `apps/web` yang meniru satu unit loker LOKTA — panel kiosk dengan QR stasiun yang berganti tiap 30 detik, grid kompartemen yang pintunya terbuka saat ada unlock command, sensor paket, tombol tutup pintu, log event — dan terhubung ke backend Plan 1 sebagai akun `device`.

**Architecture:** Inti simulator adalah *reducer* murni (`engine.ts`) yang menerima event (unlock command, pintu terbuka, paket masuk/keluar, pintu ditutup, tick) dan mengembalikan state baru plus daftar *effect* (lapor ke server, jadwalkan event). Semua I/O lewat interface `DeviceApi`: implementasi Supabase untuk aplikasi, implementasi palsu untuk test. Hook React (`useLockerDevice`) menjalankan reducer, mengeksekusi effect, dan berlangganan Realtime (`unlock_commands`, `compartments`) untuk stasiun yang login.

**Tech Stack:** Vite + React 19 + TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion (animasi pintu), `qrcode.react`, `@supabase/supabase-js` v2, Vitest + Testing Library + jsdom, `@lokta/shared` (workspace).

**Spec:** [`prd.md`](../../../prd.md) §8.1 (SIM-1..6, SIM-11, SIM-12), §6.3 Mode 1, §11 kontrak perangkat · Roadmap: [`2026-11-26-lokta-roadmap.md`](2026-11-26-lokta-roadmap.md) · Backend: Plan 1 (`supabase/README.md`)

## Global Constraints

- Simulator login sebagai akun role `device`; akun lain ditolak dengan pesan **"Akun ini bukan akun loker"**.
- QR kiosk = `encodeStationQr(stationId, nonce)` dari `@lokta/shared`; dirotasi lewat RPC `device_rotate_nonce()` segera saat start lalu tiap **30 detik** (`STATION_QR_ROTATE_SEC`); kode manual 6 karakter (`short_code`) ditampilkan di bawah QR.
- Heartbeat `device_heartbeat(90, 150)` segera saat start lalu tiap **15 detik** (`HEARTBEAT_SEC`). Slider baterai/solar adalah Plan 5.
- Laporan sensor hanya lewat `device_report(compartment, type)` dengan `type ∈ door_open | door_close | parcel_in | parcel_out`.
- Pintu terbuka > **60 detik** → kiosk menampilkan peringatan (PRD §6.3).
- Query tabel selalu menyebut kolom eksplisit — `select('*')` pada `stations`/`profiles` gagal `42501` (kolom rahasia tidak di-grant).
- Tidak ada service-role key di web; hanya `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`.
- Teks UI Bahasa Indonesia, diambil dari `src/copy.ts` (lihat Task 1).
- Konstanta waktu engine: `DOOR_ANIMATION_MS = 600`, `AUTO_PARCEL_MS = 2000`, `AUTO_CLOSE_MS = 3500`, `DOOR_LEFT_OPEN_MS = 60000`, `LOG_LIMIT = 200`, `PENDING_COMMAND_WINDOW_MS = 60000`.
- Warna mengikuti mockup: navy `#0A3D7A` (primer), biru muda kartu `#E6EEF8`; LED kompartemen: hijau = pintu terbuka, biru = berisi paket, abu = kosong, kuning = direservasi, merah = maintenance.
- Setiap task diakhiri commit Conventional Commits dengan trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Tab di-reload saat pintu terbuka** — state pintu/paket harus dipulihkan dari DB (`compartments.door_state`, `has_parcel`), bukan kembali ke "terkunci". → Task 2 (`loaded` event) + Task 6 test "restores open door after reload".
2. **Unlock command dikirim saat simulator belum subscribe** (sedang loading/reconnect) — command `pending` ≤ 60 detik terakhir dijalankan saat start; yang lebih lama diabaikan. → Task 3 (`recentPendingCommands`) + Task 7 test.
3. **Stasiun yang sama dibuka di dua tab** — keduanya akan merotasi nonce dan saling membatalkan QR; tab kedua harus menolak jalan dengan pesan **"Stasiun ini sudah dibuka di tab lain"**. → Task 4 (`claimStationTab`).
4. **Koneksi putus** — rotasi nonce/heartbeat gagal: QR lama tetap tampil dengan status **"Loker offline — menyambung ulang…"**, coba lagi tiap 5 detik, kembali normal saat berhasil. → Task 5 + Task 7.
5. **Unlock command datang untuk pintu yang sudah terbuka** (mis. kurir scan dua kali) — jangan animasi ulang; tetap laporkan `door_open` agar command ditandai `executed`. → Task 2.

---

## File Structure

```
apps/web/
├── package.json  vite.config.ts  tsconfig.json  index.html  .env.example
├── src/
│   ├── main.tsx  App.tsx  index.css
│   ├── copy.ts                         # semua teks UI
│   ├── lib/supabase.ts                 # createClient dari env
│   ├── device/
│   │   ├── types.ts                    # CompartmentRow, UnlockCommand, DeviceApi
│   │   ├── supabaseApi.ts              # createSupabaseDeviceApi(client)
│   │   ├── fakeApi.ts                  # FakeDeviceApi (test & storybook manual)
│   │   └── tabGuard.ts                 # claimStationTab
│   ├── simulator/
│   │   ├── engine.ts                   # reducer murni + effects
│   │   ├── useLockerDevice.ts          # menjalankan engine + realtime + effects
│   │   ├── useNonceRotation.ts         # rotasi QR + retry
│   │   └── useHeartbeat.ts
│   └── components/
│       ├── LoginScreen.tsx
│       ├── SimulatorScreen.tsx         # layout: loker kiri, kiosk kanan, log bawah
│       ├── LockerScene.tsx  CompartmentDoor.tsx
│       ├── KioskPanel.tsx
│       └── EventLog.tsx
└── tests: *.test.ts(x) di samping file; integration: src/device/supabaseApi.integration.test.ts
```

---

### Task 1: Scaffold `apps/web`

**Files:**
- Create: `apps/web/package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.env.example`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/copy.ts`, `src/lib/supabase.ts`, `src/test-setup.ts`
- Test: `apps/web/src/App.test.tsx`

**Interfaces:**
- Produces:
  - Paket `@lokta/web`, scripts: `dev` (`vite`), `build` (`tsc -b && vite build`), `test` (`vitest run --exclude "**/*.integration.test.ts"`), `test:integration` (`vitest run integration`), `typecheck`.
  - `supabase: SupabaseClient<Database>` dari `src/lib/supabase.ts` (`createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)`); `.env.example` berisi `VITE_SUPABASE_URL=http://127.0.0.1:54321` dan `VITE_SUPABASE_PUBLISHABLE_KEY=` (nilai diisi dari output `pnpm db:start`, file `.env.local` di-gitignore).
  - `copy` (objek `as const`):
    ```ts
    export const copy = {
      appTitle: 'LOKTA Locker Simulator',
      login: { title: 'Masuk sebagai loker', email: 'Email perangkat', password: 'Password', submit: 'Masuk', notDevice: 'Akun ini bukan akun loker', failed: 'Email atau password salah' },
      otherTab: 'Stasiun ini sudah dibuka di tab lain',
      kiosk: {
        idle: 'Silakan scan QR dengan aplikasi LOKTA',
        manualCode: 'Kode manual',
        open: (n: number) => `Loker #${n} terbuka`,
        hint: { dropoff: 'Masukkan paket lalu tutup pintu', pickup: 'Ambil paket Anda lalu tutup pintu', admin: 'Dibuka oleh operator' },
        doorLeftOpen: (n: number) => `Pintu loker #${n} belum ditutup`,
        offline: 'Loker offline — menyambung ulang…',
      },
      controls: { parcelIn: 'Masukkan paket', parcelOut: 'Ambil paket', close: 'Tutup pintu', auto: 'Mode otomatis', logout: 'Keluar' },
      log: { title: 'Log perangkat' },
    } as const;
    ```

- [ ] **Step 1: Scaffold** — `pnpm create vite@latest apps/web --template react-ts`, ubah nama paket ke `@lokta/web`, tambah deps `@supabase/supabase-js framer-motion qrcode.react @lokta/shared@workspace:*`, devDeps `tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event`. `vite.config.ts`: plugin react + tailwind; `test: { environment: 'jsdom', setupFiles: './src/test-setup.ts' }`. `index.css`: `@import "tailwindcss";` + `@theme { --color-navy: #0A3D7A; --color-card: #E6EEF8; }`. Tambahkan `.env.local` ke `.gitignore` root (sudah tercakup `.env.*`, verifikasi).

- [ ] **Step 2: Write the failing test** — `src/App.test.tsx`
```tsx
import { render, screen } from '@testing-library/react';
import App from './App';
it('shows the simulator title and login form when signed out', () => {
  render(<App />);
  expect(screen.getByText('LOKTA Locker Simulator')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Masuk' })).toBeInTheDocument();
});
```
`App` menerima prop opsional `api?: DeviceApi` untuk test; default `createSupabaseDeviceApi(supabase)` — di Task 1 cukup render `LoginScreen` statis (form email, password, tombol "Masuk").

- [ ] **Step 3: Run test to verify it fails** — Run: `pnpm --filter @lokta/web test` · Expected: FAIL (judul belum ada).
- [ ] **Step 4: Implement** `App.tsx` + `LoginScreen.tsx` statis memakai `copy`.
- [ ] **Step 5: Run test** — Expected: PASS. Juga `pnpm --filter @lokta/web build` sukses.
- [ ] **Step 6: Commit** — `feat(web): scaffold Vite React simulator app`

---

### Task 2: Engine simulator (reducer murni)

**Files:**
- Create: `apps/web/src/device/types.ts`, `apps/web/src/simulator/engine.ts`
- Test: `apps/web/src/simulator/engine.test.ts`

**Interfaces:**
- Produces (`device/types.ts`):
  ```ts
  export type CompartmentRow = { id: string; number: number; size: CompartmentSize; status: 'available'|'reserved'|'occupied'|'maintenance'; door_state: 'locked'|'open'; has_parcel: boolean; temperature_c: number | null };
  export type UnlockPurpose = 'dropoff' | 'pickup' | 'admin';
  export type UnlockCommand = { id: string; compartment_id: string; purpose: UnlockPurpose; status: 'pending'|'executed'|'failed'; created_at: string };
  export type SensorEvent = 'door_open' | 'door_close' | 'parcel_in' | 'parcel_out';
  ```
- Produces (`engine.ts`):
  ```ts
  export type DoorPhase = 'locked' | 'opening' | 'open';
  export type CompartmentView = CompartmentRow & { phase: DoorPhase; openedAt: number | null; purpose: UnlockPurpose | null };
  export type KioskMessage =
    | { kind: 'idle' } | { kind: 'open'; number: number; purpose: UnlockPurpose }
    | { kind: 'door_left_open'; number: number } | { kind: 'offline' };
  export type LogEntry = { at: number; level: 'info' | 'warn' | 'error'; text: string };
  export type LockerState = { station: { id: string; name: string } | null; compartments: Record<string, CompartmentView>; order: string[]; online: boolean; autoMode: boolean; kiosk: KioskMessage; log: LogEntry[] };
  export type LockerEvent =
    | { type: 'loaded'; station: { id: string; name: string }; compartments: CompartmentRow[]; now: number }
    | { type: 'unlock_command'; command: UnlockCommand; now: number }
    | { type: 'door_opened'; compartmentId: string; now: number }
    | { type: 'parcel'; compartmentId: string; present: boolean; now: number }
    | { type: 'door_closed'; compartmentId: string; now: number }
    | { type: 'remote_update'; row: CompartmentRow; now: number }
    | { type: 'connection'; online: boolean; now: number }
    | { type: 'set_auto'; on: boolean; now: number }
    | { type: 'tick'; now: number }
    | { type: 'report_failed'; compartmentId: string; event: SensorEvent; message: string; now: number };
  export type Effect =
    | { kind: 'report'; compartmentId: string; event: SensorEvent }
    | { kind: 'schedule'; afterMs: number; event: LockerEvent };
  export const initialLockerState: LockerState; // station null, online false, autoMode false, kiosk idle
  export function reduce(state: LockerState, event: LockerEvent): { state: LockerState; effects: Effect[] };
  export function kioskMessage(state: LockerState, now: number): KioskMessage; // turunan, dipakai reduce
  ```

Aturan (setiap event menambah satu `LogEntry` berbahasa Indonesia; log dibatasi `LOG_LIMIT`, terbaru di depan):

| Event | Perubahan | Effects |
|---|---|---|
| `loaded` | isi `compartments` (phase = `open` bila `door_state='open'`, `openedAt = now`), `order` urut `number`, `online = true` | — |
| `unlock_command` (pintu `locked`) | phase `opening`, `purpose = command.purpose` | `schedule(DOOR_ANIMATION_MS, door_opened)` |
| `unlock_command` (pintu sudah `opening`/`open`) | tidak berubah, log warn | `report door_open` (agar command executed) hanya bila `open` |
| `unlock_command` (kompartemen tak dikenal) | log warn | — |
| `door_opened` | phase/door_state `open`, `openedAt = now` | `report door_open`; bila `autoMode`: `schedule(AUTO_PARCEL_MS, parcel{present: purpose==='dropoff'})` (tidak untuk `admin`) dan `schedule(AUTO_CLOSE_MS, door_closed)` |
| `parcel` (hanya saat `open`, dan nilai berubah) | `has_parcel = present` | `report parcel_in`/`parcel_out` |
| `door_closed` (hanya saat `open`) | phase/door_state `locked`, `openedAt = null`, `purpose = null` | `report door_close` |
| `remote_update` | timpa `status`, `has_parcel`, `temperature_c` dari server; **tidak** menimpa `phase` lokal yang `opening` | — |
| `connection` | `online` | — |
| `tick` | hanya menghitung ulang `kiosk` | — |
| `report_failed` | log error | — |

`kiosk` dihitung ulang setelah setiap event: `offline` bila `!online`; selain itu `door_left_open` untuk pintu `open` dengan `now - openedAt > DOOR_LEFT_OPEN_MS` (nomor terkecil); selain itu `open` untuk pintu `open` terbaru; selain itu `idle`.

- [ ] **Step 1: Write the failing tests** — `engine.test.ts` (helper `rows()` membuat 3 kompartemen #1 S, #2 M, #3 L, `locked`):
```ts
const loaded = (extra: Partial<CompartmentRow> = {}) =>
  reduce(initialLockerState, { type: 'loaded', station: { id: 'st', name: 'MRT Fatmawati' }, compartments: rows(extra), now: 0 }).state;
const cmd = (purpose: UnlockPurpose = 'pickup', compartment_id = 'c2'): UnlockCommand =>
  ({ id: 'cmd1', compartment_id, purpose, status: 'pending', created_at: '' });

it('opens a door with animation then reports door_open', () => {
  const a = reduce(loaded(), { type: 'unlock_command', command: cmd(), now: 1 });
  expect(a.state.compartments.c2.phase).toBe('opening');
  expect(a.effects).toEqual([{ kind: 'schedule', afterMs: 600, event: { type: 'door_opened', compartmentId: 'c2', now: 601 } }]);
  const b = reduce(a.state, { type: 'door_opened', compartmentId: 'c2', now: 601 });
  expect(b.state.compartments.c2.door_state).toBe('open');
  expect(b.effects).toEqual([{ kind: 'report', compartmentId: 'c2', event: 'door_open' }]);
  expect(b.state.kiosk).toEqual({ kind: 'open', number: 2, purpose: 'pickup' });
});
it('reports parcel and close only while the door is open', () => {
  const closed = loaded();
  expect(reduce(closed, { type: 'parcel', compartmentId: 'c2', present: true, now: 1 }).effects).toEqual([]);
  expect(reduce(closed, { type: 'door_closed', compartmentId: 'c2', now: 1 }).effects).toEqual([]);
  const open = reduce(reduce(closed, { type: 'unlock_command', command: cmd('dropoff'), now: 1 }).state, { type: 'door_opened', compartmentId: 'c2', now: 601 }).state;
  expect(reduce(open, { type: 'parcel', compartmentId: 'c2', present: true, now: 700 }).effects).toEqual([{ kind: 'report', compartmentId: 'c2', event: 'parcel_in' }]);
  const shut = reduce(open, { type: 'door_closed', compartmentId: 'c2', now: 800 });
  expect(shut.effects).toEqual([{ kind: 'report', compartmentId: 'c2', event: 'door_close' }]);
  expect(shut.state.kiosk).toEqual({ kind: 'idle' });
});
it('does not re-animate an already open door but re-reports door_open', () => { /* open c2, then unlock_command again → phase stays 'open', effects = [report door_open] */ });
it('auto mode drops a parcel for dropoff and closes the door', () => {
  const s = reduce(reduce(loaded(), { type: 'set_auto', on: true, now: 0 }).state, { type: 'unlock_command', command: cmd('dropoff'), now: 1 }).state;
  const r = reduce(s, { type: 'door_opened', compartmentId: 'c2', now: 601 });
  expect(r.effects).toContainEqual({ kind: 'schedule', afterMs: 2000, event: { type: 'parcel', compartmentId: 'c2', present: true, now: 2601 } });
  expect(r.effects).toContainEqual({ kind: 'schedule', afterMs: 3500, event: { type: 'door_closed', compartmentId: 'c2', now: 4101 } });
});
it('auto mode does not touch parcels for admin unlocks', () => { /* purpose 'admin' → only the door_closed schedule */ });
it('warns when a door stays open longer than 60 s', () => {
  // open at 601 → tick at 60_602 → kiosk { kind: 'door_left_open', number: 2 }
});
it('restores an open door from the database on load', () => {
  expect(loaded({ door_state: 'open' }).compartments.c1.phase).toBe('open');
});
it('ignores unknown compartments and caps the log', () => { /* unknown id → effects [] ; 250 ticks with log → log.length === 200 */ });
it('shows offline above everything else', () => { /* connection false → kiosk offline even with an open door */ });
it('remote updates do not override a local opening animation', () => { /* phase 'opening' kept, has_parcel taken from row */ });
```
(`schedule` effect membawa event dengan `now = now + afterMs`; executor memakai waktu nyata saat menembak, tetapi test memastikan bentuknya.)

- [ ] **Step 2: Run** — `pnpm --filter @lokta/web test engine` · Expected: FAIL (modul tidak ada).
- [ ] **Step 3: Implement** `types.ts` + `engine.ts` sesuai tabel. Tanpa dependensi React.
- [ ] **Step 4: Run** — Expected: PASS (10 test).
- [ ] **Step 5: Commit** — `feat(web): add pure locker simulator engine`

---

### Task 3: `DeviceApi` — implementasi Supabase, palsu, dan integration test

**Files:**
- Create: `apps/web/src/device/supabaseApi.ts`, `apps/web/src/device/fakeApi.ts`
- Modify: `apps/web/src/device/types.ts` (tambah interface)
- Test: `apps/web/src/device/supabaseApi.integration.test.ts`, `apps/web/src/device/fakeApi.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export type NonceInfo = { nonce: string; shortCode: string; expiresAt: string };
  export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';
  export class DeviceApiError extends Error { constructor(public code: 'invalid_credentials' | 'not_device' | 'network' | string, message?: string) }
  export interface DeviceApi {
    signIn(email: string, password: string): Promise<void>;          // invalid_credentials
    signOut(): Promise<void>;
    loadStation(): Promise<{ station: { id: string; name: string }; compartments: CompartmentRow[] }>; // not_device
    rotateNonce(): Promise<NonceInfo>;
    heartbeat(batteryPct: number, solarWatt: number): Promise<void>;
    report(compartmentId: string, event: SensorEvent): Promise<void>;
    recentPendingCommands(stationId: string, windowMs: number): Promise<UnlockCommand[]>; // oldest first
    subscribe(stationId: string, h: { onCommand(c: UnlockCommand): void; onCompartment(r: CompartmentRow): void; onStatus(s: ChannelStatus): void }): () => void;
  }
  ```
- `createSupabaseDeviceApi(client: SupabaseClient<Database>): DeviceApi`:
  - `loadStation`: `profiles.select('role, station_id').eq('id', user.id).single()` → bila `role !== 'device'` atau `station_id` null → `DeviceApiError('not_device')`; lalu `stations.select('id, name')` dan `compartments.select('id, number, size, status, door_state, has_parcel, temperature_c').eq('station_id', id).order('number')`.
  - `rotateNonce`: `rpc('device_rotate_nonce')` → map `short_code`→`shortCode`, `expires_at`→`expiresAt`.
  - `recentPendingCommands`: `unlock_commands.select('id, compartment_id, purpose, status, created_at').eq('station_id', id).eq('status','pending').gte('created_at', new Date(Date.now()-windowMs).toISOString()).order('created_at')`.
  - `subscribe`: satu channel `station:<id>` dengan `postgres_changes` `INSERT` pada `unlock_commands` (`filter: station_id=eq.<id>`) dan `UPDATE` pada `compartments` (`filter: station_id=eq.<id>`); kembalikan fungsi `removeChannel`.
  - Error RPC/PostgREST dipetakan ke `DeviceApiError(message)` (pesan = kode P0001 dari server, mis. `forbidden`).
- `class FakeDeviceApi implements DeviceApi` — state in-memory; helper test: `emitCommand(cmd)`, `emitCompartment(row)`, `emitStatus(s)`, `failNext(method, error)`, `calls: { method: string; args: unknown[] }[]`.

- [ ] **Step 1: Write the failing integration test** (butuh `pnpm db:start` + seed; dilewati otomatis bila `VITE_SUPABASE_URL` tidak bisa dihubungi — `describe.skipIf(!(await reachable()))`):
```ts
// device-1@lokta.test = MRT Fatmawati (seed); courier@lokta.test; password demo dari seed
it('device loads its station with explicit columns', async () => {
  const api = createSupabaseDeviceApi(newClient());
  await api.signIn('device-1@lokta.test', DEMO_PASSWORD);
  const { station, compartments } = await api.loadStation();
  expect(station.name).toBe('MRT Fatmawati');
  expect(compartments).toHaveLength(16);
});
it('rejects a non-device account', async () => {
  const api = createSupabaseDeviceApi(newClient());
  await api.signIn('customer@lokta.test', DEMO_PASSWORD);
  await expect(api.loadStation()).rejects.toMatchObject({ code: 'not_device' });
});
it('receives an unlock command over realtime after a courier scans the kiosk QR', async () => {
  const device = createSupabaseDeviceApi(newClient());
  await device.signIn('device-1@lokta.test', DEMO_PASSWORD);
  const { station } = await device.loadStation();
  const got = new Promise<UnlockCommand>((resolve) => {
    const off = device.subscribe(station.id, { onCommand: (c) => { off(); resolve(c); }, onCompartment: () => {}, onStatus: () => {} });
  });
  await waitForSubscribed(); // helper: tunggu onStatus('SUBSCRIBED') atau 3 s
  const { nonce } = await device.rotateNonce();
  const courier = newClient();
  await courier.auth.signInWithPassword({ email: 'courier@lokta.test', password: DEMO_PASSWORD });
  const r = await courier.rpc('request_unlock', { p_station: station.id, p_code: nonce });
  expect(r.error).toBeNull();
  const cmd = await got;
  expect(cmd.purpose).toBe('dropoff');
  await device.report(cmd.compartment_id, 'door_open');
  await device.report(cmd.compartment_id, 'door_close'); // tanpa paket → order tetap menunggu (Plan 1)
});
```
Test ini mengubah data seed (courier mengklaim order demo `LKT000101`); jalankan `pnpm db:reset` sebelum `test:integration`. `DEMO_PASSWORD` dibaca dari `process.env.LOKTA_DEMO_PASSWORD ?? 'lokta-demo-123'` (nilai sama dengan `supabase/seed.sql`).

`fakeApi.test.ts`: `emitCommand` memanggil `onCommand` subscriber; `failNext('rotateNonce', new DeviceApiError('network'))` membuat panggilan berikutnya reject lalu panggilan sesudahnya sukses.

- [ ] **Step 2: Run** — `pnpm db:reset && pnpm --filter @lokta/web test:integration` · Expected: FAIL (`createSupabaseDeviceApi` tidak ada).
- [ ] **Step 3: Implement** `supabaseApi.ts`, `fakeApi.ts`.
- [ ] **Step 4: Run** — `pnpm db:reset && pnpm --filter @lokta/web test:integration && pnpm --filter @lokta/web test` · Expected: PASS. Bila test realtime gagal karena RLS realtime, perbaiki di migration baru Plan 1-style (bukan di web) dan catat sebagai ruling.
- [ ] **Step 5: Commit** — `feat(web): add Supabase and fake device APIs with realtime integration test`

---

### Task 4: Login, pemuatan stasiun, dan penjaga satu tab

**Files:**
- Create: `apps/web/src/device/tabGuard.ts`, `apps/web/src/components/SimulatorScreen.tsx` (placeholder: nama stasiun + tombol Keluar)
- Modify: `apps/web/src/App.tsx`, `apps/web/src/components/LoginScreen.tsx`
- Test: `apps/web/src/device/tabGuard.test.ts`, `apps/web/src/App.test.tsx`

**Interfaces:**
- Produces:
  - `type ChannelLike = { postMessage(m: unknown): void; onmessage: ((e: { data: unknown }) => void) | null; close(): void }`
  - `claimStationTab(stationId: string, open: (name: string) => ChannelLike = (n) => new BroadcastChannel(n), waitMs = 300): Promise<{ leader: boolean; release(): void }>` — channel `lokta-station-<id>`; kirim `{t:'who'}`; bila ada balasan `{t:'here'}` dalam `waitMs` → `leader:false`; leader membalas setiap `who` dengan `here`.
  - `App` state: `signed_out → loading → ready(station) | error(message) | other_tab`.
- Alur: submit login → `api.signIn` → `api.loadStation` → `claimStationTab` → `ready`. Error `invalid_credentials` → `copy.login.failed`; `not_device` → `copy.login.notDevice` dan `api.signOut()`; bukan leader → layar `copy.otherTab` (tanpa rotasi/heartbeat).

- [ ] **Step 1: Write the failing tests**
```ts
// tabGuard.test.ts — memakai bus in-memory: openFake(name) mengembalikan ChannelLike yang menyiarkan ke channel lain bernama sama
it('first tab becomes leader, second is refused', async () => {
  const bus = makeBus();
  const a = await claimStationTab('st', bus.open, 20);
  const b = await claimStationTab('st', bus.open, 20);
  expect([a.leader, b.leader]).toEqual([true, false]);
});
it('a released leader lets the next tab lead', async () => { /* a.release(); c = claim → leader true */ });
it('different stations do not interfere', async () => { /* 'st1' and 'st2' both leader */ });
```
```tsx
// App.test.tsx (FakeDeviceApi + bus palsu disuntik lewat props)
it('signs in a device and shows its station', async () => { /* type email/password, click Masuk → 'MRT Fatmawati' visible */ });
it('rejects a customer account with the not-device message', async () => {
  /* fake.loadStation rejects not_device → 'Akun ini bukan akun loker' visible and signOut called */
});
it('shows the other-tab message when the station is already open', async () => { /* claim returns leader:false */ });
it('shows a credential error', async () => { /* signIn rejects invalid_credentials → 'Email atau password salah' */ });
```
`App` props: `{ api?: DeviceApi; openChannel?: (name: string) => ChannelLike }`.

- [ ] **Step 2: Run** — `pnpm --filter @lokta/web test` · Expected: FAIL.
- [ ] **Step 3: Implement** `tabGuard.ts`, alur `App`, `LoginScreen` (controlled form, tombol disabled saat loading).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(web): add device login, station loading and single-tab guard`

---

### Task 5: Panel kiosk — QR berotasi, kode manual, status

**Files:**
- Create: `apps/web/src/simulator/useNonceRotation.ts`, `apps/web/src/components/KioskPanel.tsx`
- Test: `apps/web/src/simulator/useNonceRotation.test.ts`, `apps/web/src/components/KioskPanel.test.tsx`

**Interfaces:**
- Consumes: `DeviceApi.rotateNonce` (Task 3), `encodeStationQr` (`@lokta/shared`), `KioskMessage` (Task 2), `copy`.
- Produces:
  - `useNonceRotation(api: DeviceApi, opts?: { periodMs?: number /*30000*/; retryMs?: number /*5000*/ }): { nonce: NonceInfo | null; failing: boolean; secondsLeft: number }` — rotasi segera saat mount, lalu tiap `periodMs`; bila gagal: `failing = true`, nonce lama dipertahankan, coba lagi tiap `retryMs` sampai sukses (lalu kembali ke jadwal `periodMs`); `secondsLeft` hitung mundur per detik untuk progress bar.
  - `KioskPanel({ stationId, stationName, nonce, secondsLeft, message, now }: { ...; message: KioskMessage; now: Date })` — QR (`QRCodeSVG`, value `encodeStationQr(stationId, nonce.nonce)`, `aria-label="QR stasiun"`), kode manual di bawahnya (huruf besar, spasi `ABC DEF`), progress bar 30 detik, nama stasiun, jam `HH:mm`, dan pesan sesuai `message` (`idle`/`open` + hint/`door_left_open`/`offline`). Saat `nonce === null` tampilkan skeleton "Menyiapkan QR…".

- [ ] **Step 1: Write the failing tests** (Vitest fake timers + `FakeDeviceApi`):
```ts
it('rotates immediately and every 30 s', async () => {
  const { result } = renderHook(() => useNonceRotation(fake));
  await waitFor(() => expect(result.current.nonce?.nonce).toBe('n1'));
  await act(() => vi.advanceTimersByTimeAsync(30_000));
  expect(result.current.nonce?.nonce).toBe('n2');
});
it('keeps the last QR and retries every 5 s while failing', async () => {
  // n1 ok; failNext rotateNonce; advance 30 s → failing true, nonce still n1; advance 5 s → n2, failing false
});
```
```tsx
it('renders the station QR and spaced manual code', () => {
  render(<KioskPanel stationId={SID} stationName="MRT Fatmawati" nonce={{ nonce: 'abc', shortCode: 'K7Q2MX', expiresAt: '' }} secondsLeft={30} message={{ kind: 'idle' }} now={new Date(2026, 10, 26, 9, 5)} />);
  expect(screen.getByLabelText('QR stasiun')).toBeInTheDocument();
  expect(screen.getByText('K7Q 2MX')).toBeInTheDocument();
  expect(screen.getByText('Silakan scan QR dengan aplikasi LOKTA')).toBeInTheDocument();
  expect(screen.getByText('09:05')).toBeInTheDocument();
});
it('shows the open message with the purpose hint', () => { /* {kind:'open', number:13, purpose:'dropoff'} → 'Loker #13 terbuka' + 'Masukkan paket lalu tutup pintu' */ });
it('shows the offline message', () => { /* 'Loker offline — menyambung ulang…' */ });
```
Untuk memastikan isi QR, `KioskPanel` juga menaruh `data-qr-value` pada elemen SVG; test: `expect(svg.dataset.qrValue).toBe(\`LOKTA:S:${SID}:abc\`)`.

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** hook + komponen.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(web): add kiosk panel with rotating station QR`

---

### Task 6: Scene loker, kontrol sensor, mode otomatis, dan log — dihubungkan ke engine

**Files:**
- Create: `apps/web/src/simulator/useLockerDevice.ts`, `apps/web/src/components/LockerScene.tsx`, `apps/web/src/components/CompartmentDoor.tsx`, `apps/web/src/components/EventLog.tsx`
- Modify: `apps/web/src/components/SimulatorScreen.tsx`
- Test: `apps/web/src/simulator/useLockerDevice.test.ts`, `apps/web/src/components/SimulatorScreen.test.tsx`

**Interfaces:**
- Consumes: `reduce`, `initialLockerState`, `Effect` (Task 2); `DeviceApi` (Task 3); `KioskPanel`, `useNonceRotation` (Task 5).
- Produces:
  - `type LockerInput = LockerEvent extends infer E ? (E extends LockerEvent ? Omit<E, 'now'> : never) : never` (diekspor dari `engine.ts`)
  - `useLockerDevice(api: DeviceApi, initial: { station: {id:string;name:string}; compartments: CompartmentRow[] }): { state: LockerState; dispatch(e: LockerInput): void }` — memanggil `loaded` saat mount; `subscribe` → `unlock_command` / `remote_update` / `connection` (`SUBSCRIBED` → online, status lain → offline); interval `tick` tiap 1 detik; eksekutor effect: `report` → `api.report` (gagal → `report_failed`), `schedule` → `setTimeout` lalu dispatch event dengan `now = Date.now()`; membersihkan timer & channel saat unmount.
  - `LockerScene({ compartments, order, onParcel, onClose })` — grid 4 kolom bergaya prototipe (Lampiran 9): tinggi pintu S 1×, M 2×, L 3× satuan; nomor besar; LED sesuai Global Constraints.
  - `CompartmentDoor` — Framer Motion: `rotateY` 0° → −75° selama `DOOR_ANIMATION_MS` saat `phase !== 'locked'`; saat terbuka tampil tombol `copy.controls.parcelIn`/`parcelOut` (sesuai `has_parcel`) dan `copy.controls.close`; ikon paket bila `has_parcel`. Tombol punya `aria-label` berisi nomor, mis. `"Tutup pintu loker #13"`.
  - `EventLog({ entries })` — daftar `HH:mm:ss — teks`, warna per level, maks tinggi dengan scroll.
  - `SimulatorScreen({ api, station, compartments, onLogout })` — layout desktop: loker (kiri, 2/3), kiosk (kanan, 1/3), toolbar (toggle `copy.controls.auto`, tombol Keluar), log di bawah. Lebar < 768 px: kiosk di atas, loker, lalu log.

- [ ] **Step 1: Write the failing tests**
```ts
// useLockerDevice.test.ts (fake timers, FakeDeviceApi)
it('opens on a realtime command and reports door_open after the animation', async () => {
  const { result } = renderHook(() => useLockerDevice(fake, seed));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitCommand({ id: 'k', compartment_id: 'c13', purpose: 'dropoff', status: 'pending', created_at: '' }));
  expect(result.current.state.compartments.c13.phase).toBe('opening');
  await act(() => vi.advanceTimersByTimeAsync(600));
  expect(fake.calls).toContainEqual({ method: 'report', args: ['c13', 'door_open'] });
});
it('logs a failed report instead of crashing', async () => { /* failNext('report') → log level error */ });
it('goes offline when the channel errors', () => { /* emitStatus('CHANNEL_ERROR') → state.online false */ });
it('restores an open door after reload', () => { /* seed row door_state 'open' → phase 'open' */ });
it('cleans up the subscription on unmount', () => { /* unmount → fake unsubscribed */ });
```
```tsx
// SimulatorScreen.test.tsx
it('full drop-off by hand: open, insert parcel, close', async () => {
  // emit command for #13 → advance 600 ms → click 'Masukkan paket' (aria 'Masukkan paket loker #13') → click 'Tutup pintu loker #13'
  // fake.calls report sequence: door_open, parcel_in, door_close; kiosk returns to idle text
});
it('auto mode completes a pickup without clicks', async () => {
  // toggle 'Mode otomatis'; seed #14 has_parcel true; emit pickup command → advance 4100 ms
  // reports: door_open, parcel_out, door_close
});
```
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** hook dan komponen.
- [ ] **Step 4: Run** — Expected: PASS; `pnpm --filter @lokta/web build` sukses.
- [ ] **Step 5: Commit** — `feat(web): add interactive locker scene wired to the engine`

---

### Task 7: Heartbeat, pemulihan command tertunda, status offline, README & demo

**Files:**
- Create: `apps/web/src/simulator/useHeartbeat.ts`, `apps/web/README.md`
- Modify: `apps/web/src/simulator/useLockerDevice.ts`, `apps/web/src/components/SimulatorScreen.tsx`, root `package.json` (script `dev:web`)
- Test: `apps/web/src/simulator/useHeartbeat.test.ts`, tambahan di `useLockerDevice.test.ts`

**Interfaces:**
- Produces:
  - `useHeartbeat(api: DeviceApi, opts?: { periodMs?: number /*15000*/; retryMs?: number /*5000*/; battery?: number /*90*/; solar?: number /*150*/ }): { ok: boolean; lastOkAt: number | null }` — kirim segera lalu tiap `periodMs`; gagal → `ok=false`, retry tiap `retryMs`.
  - `useLockerDevice`: setelah `SUBSCRIBED` pertama, panggil `api.recentPendingCommands(station.id, PENDING_COMMAND_WINDOW_MS)` dan dispatch `unlock_command` untuk tiap command yang belum pernah diproses (dedup berdasarkan `command.id`, juga terhadap command realtime).
  - `SimulatorScreen`: status koneksi gabungan `online = channelSubscribed && heartbeat.ok && !rotation.failing` diteruskan sebagai event `connection`; badge di toolbar "Online"/"Offline".
  - Root script: `"dev:web": "pnpm --filter @lokta/web dev"`.

- [ ] **Step 1: Write the failing tests**
```ts
it('sends a heartbeat immediately and every 15 s', async () => { /* calls heartbeat(90,150) at 0 and 15 s */ });
it('marks not ok and retries every 5 s on failure', async () => { /* failNext heartbeat → ok false → +5 s → ok true */ });
it('replays pending commands issued while not subscribed, once', async () => {
  // fake.pending = [cmd A]; emitStatus SUBSCRIBED → A dispatched (phase opening); emitCommand(A) again → no second schedule
});
it('ignores pending commands older than 60 s', async () => { /* fake.recentPendingCommands respects windowMs; assert called with 60000 */ });
```
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; tulis `apps/web/README.md`: cara isi `.env.local`, `pnpm db:start`, `pnpm dev:web`, daftar akun device per stasiun (rujuk `supabase/README.md`), dan **skrip demo manual**:
  1. Buka simulator, login `device-1@lokta.test` (MRT Fatmawati).
  2. Di Studio SQL editor, jalankan sebagai kurir `request_unlock` dengan nonce yang tampil (atau pakai test integration) → pintu terbuka, log bergerak.
  3. Klik "Masukkan paket" lalu "Tutup pintu" → order demo `LKT000101` menjadi `ready_for_pickup` dan notifikasi customer tercatat.
- [ ] **Step 4: Run semua** — `pnpm test` (shared + web) · `pnpm db:reset && pnpm --filter @lokta/web test:integration` · `pnpm --filter @lokta/web build` · Expected: semua PASS/sukses.
- [ ] **Step 5: Verifikasi di browser** — `pnpm dev:web`, buka di Browser pane, login device-1, jalankan langkah demo 2–3; ambil screenshot kiosk + pintu terbuka. Expected: QR berganti tiap 30 detik, pintu beranimasi, status order berubah di DB.
- [ ] **Step 6: Commit** — `feat(web): add heartbeat, pending command recovery and demo guide`

---

## Definition of Done (Plan 2)

- `pnpm test`, `pnpm --filter @lokta/web test:integration` (setelah `pnpm db:reset`), dan `pnpm --filter @lokta/web build` hijau.
- Demo manual: kurir (via SQL/RPC) memindai nonce kiosk → pintu simulator terbuka ≤ 2 detik (PRD §12) → drop-off manual & otomatis mengubah order menjadi `ready_for_pickup`; pickup mengubahnya menjadi `completed`.
- 7 commit conventional (satu per task).
