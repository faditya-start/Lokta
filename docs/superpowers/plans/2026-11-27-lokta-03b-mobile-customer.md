# LOKTA Plan 3b — App Mobile Customer (Expo)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App mobile LOKTA untuk customer, mengikuti mockup Lampiran 8. Alurnya: daftar/masuk → Home → cari loker di peta dengan AI Locker Advisor → Send Package → bayar (LOKTA Credit + PIN atau e-wallet simulasi) → My Orders dan detail → **QR akses (Mode 2)** yang tetap tampil walau sinyal hilang, dan bisa di-share → bayar biaya overdue untuk mendapat QR baru. Ada juga **Scan kamera (Mode 1)** sebagai cadangan, notifikasi in-app, dan Profile.

**Architecture:** `apps/mobile` memakai Expo + Expo Router (TypeScript). Semua akses data lewat interface `LoktaApi` (`src/api/types.ts`). Implementasinya ada dua: Supabase (`supabaseApi.ts`) dan palsu untuk test (`fakeApi.ts`). Layar memakai hook TanStack Query di atas `LoktaApi`. Realtime (`orders`, `notifications` milik user) meng-*invalidate* query. Logika murni dipisah dari UI dan diuji tanpa render: hitung mundur reservasi, pengelompokan notifikasi, pemetaan error ke teks, dan cache QR. Peta memakai `react-native-maps`, dengan fallback daftar (`StationMap.web.tsx`) agar app bisa dijalankan di Expo web untuk verifikasi di browser pane.

**Tech Stack:** Expo SDK terbaru dari `create-expo-app@latest` (versi dikunci di `package.json`), Expo Router, `@supabase/supabase-js` v2 + `@react-native-async-storage/async-storage`, `@tanstack/react-query`, `expo-camera`, `react-native-maps`, `expo-location`, `react-native-qrcode-svg` + `react-native-svg`, `expo-file-system` + `expo-sharing`, `expo-notifications` (lokal), `expo-secure-store`, jest-expo + `@testing-library/react-native`, `@lokta/shared`.

**Spec:** [`prd.md`](../../../prd.md) §6.1–6.3a, §7.1–7.5, §7.8, §13 · Roadmap: [`2026-11-26-lokta-roadmap.md`](2026-11-26-lokta-roadmap.md) · Backend: `supabase/README.md` (RPC, alur PIN tiket, kode error)

## Global Constraints

- Data hanya lewat `LoktaApi`; layar tidak mengimpor `supabase-js` langsung.
- Query tabel selalu menyebut kolom (`select('*')` pada `profiles`/`stations` gagal `42501`).
- Env: `EXPO_PUBLIC_SUPABASE_URL` (untuk HP: `http://<IP-LAN-laptop>:54321`, bukan `127.0.0.1`) dan `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Tanpa service key.
- Sesi auth disimpan dengan AsyncStorage (`persistSession: true`, `detectSessionInUrl: false`), karena app ini milik satu orang.
- RPC dan kodenya persis seperti backend: `station_availability`, `quote_price`, `create_order`, `cancel_order`, `verify_pin`, `set_pin`, `pay_order(p_order, p_method, p_pin_ticket)`, `topup_wallet`, `order_access_state`, `issue_access_token`, `pay_overdue(p_order, p_method, p_pin_ticket)`, `request_unlock`.
- PIN 6 digit. Alurnya `verify_pin` → tiket (2 menit, sekali pakai) → bayar. Bila pembayaran gagal `invalid_pin_ticket`, minta PIN lagi.
- Reservasi ditahan 15 menit (`orders.reserved_until`). Layar bayar menampilkan hitung mundur `mm:ss`.
- Teks UI Bahasa Indonesia (default) dan Inggris lewat `t()` (`src/i18n`). Teks penolakan akses diambil dari `accessErrorCopy` (`@lokta/shared`).
- Desain sesuai Lampiran 8:
  - warna navy `#0A3D7A`, header navy, kartu `#E6EEF8`, tombol rounded penuh;
  - bottom tab: Home, Maps, **Scan** (tombol tengah menonjol), Orders, Profile.
- Nama fitur: **"LOKTA Credit"**, **"LOKTA Station Pickup"**.
- Push notification jarak jauh (Expo Push) membutuhkan akun/proyek EAS milik user, jadi **di luar plan ini** (roadmap Plan 5). Plan ini memakai realtime + notifikasi lokal saat app aktif.
- Setiap task diakhiri commit Conventional Commits dengan trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **HP tanpa sinyal di depan loker.** QR terakhir yang valid harus tetap tampil dari cache, beserta label "Ditampilkan dari penyimpanan perangkat". → Task 8 test "shows the cached QR when offline".
2. **QR di cache sudah basi** (order jadi overdue, atau versi naik setelah bayar di perangkat lain). Saat online, app harus mengecek `order_access_state` dulu: overdue → tampilkan layar bayar, bukan QR; versi berbeda → terbitkan QR baru. → Task 8.
3. **PIN.** Sisa percobaan ditampilkan; saat terkunci tampil jam buka kunci; tiket kedaluwarsa di antara verifikasi dan bayar → minta PIN ulang tanpa menagih dua kali. → Task 6.
4. **Hitung mundur reservasi habis di layar bayar.** Tombol bayar mati, muncul pilihan "Pesan ulang". → Task 6.
5. **Tombol bayar ditekan dua kali** → hanya satu panggilan `pay_order`/`pay_overdue`. → Task 6 dan Task 8.

---

## File Structure

```
apps/mobile/
├── app.json  package.json  tsconfig.json  jest.config.js  .env.example  README.md
├── app/                                   # Expo Router
│   ├── _layout.tsx                        # providers + auth gate
│   ├── (auth)/login.tsx  (auth)/register.tsx
│   ├── (tabs)/_layout.tsx                 # bottom tabs + Scan button
│   ├── (tabs)/index.tsx  maps.tsx  scan.tsx  orders.tsx  profile.tsx
│   ├── station/[id].tsx                   # Check Lockers
│   ├── send/[stationId].tsx               # Send Package form
│   ├── pay/[orderId].tsx  pay-status/[orderId].tsx
│   ├── order/[id].tsx  qr/[id].tsx  overdue/[id].tsx
│   └── notifications.tsx  set-pin.tsx
└── src/
    ├── api/{types,supabaseApi,fakeApi,errors}.ts (+ tests, supabaseApi.integration.test.ts)
    ├── lib/{supabase,queryClient,realtime}.ts
    ├── i18n/{index,id,en}.ts
    ├── theme.ts
    ├── features/
    │   ├── payment/{countdown.ts,PinPad.tsx,usePinPayment.ts}
    │   ├── access/{qrCache.ts,useAccessQr.ts,shareQr.ts}
    │   ├── notifications/group.ts
    │   └── stations/{StationMap.tsx,StationMap.web.tsx,useRankedStations.ts}
    └── components/{Header,Card,Button,OrderCard,StatusBadge,EmptyState}.tsx
```

---

### Task 1: Scaffold `apps/mobile`

**Files:**
- Create: semua file dasar di atas yang bukan layar fitur (`app/_layout.tsx` minimal, `src/theme.ts`, `src/i18n/*`, `src/lib/supabase.ts`, `jest.config.js`, `.env.example`)
- Test: `apps/mobile/src/i18n/i18n.test.ts`, `apps/mobile/app/__tests__/layout.test.tsx`

**Interfaces:**
- Produces:
  - Paket `@lokta/mobile`; scripts `start`, `web`, `android`, `test` (`jest --testPathIgnorePatterns integration`), `test:integration`, `typecheck` (`tsc --noEmit`), `export:check` (`expo export --platform web --output-dir dist-check`).
  - `theme = { colors: { navy: '#0A3D7A', card: '#E6EEF8', bg: '#F5F8FC', text: '#0F172A', muted: '#64748B', success: '#16A34A', danger: '#DC2626', warning: '#D97706' }, radius: { card: 16, pill: 999 }, space: (n: number) => n * 4 }`.
  - `t(key: TKey, vars?: Record<string, string | number>): string`, `setLanguage(lang: 'id' | 'en')`, `useT()`. Kamus `id` lengkap, `en` boleh jatuh ke `id` per kunci. Placeholder `{name}`.
  - `createLoktaClient(url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY)` dengan `auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }`.

- [ ] **Step 1: Scaffold** — `pnpm create expo-app@latest apps/mobile --template default`. Hapus contoh layar template, set `"name": "@lokta/mobile"`, lalu tambah dependensi dari Tech Stack lewat `pnpm --filter @lokta/mobile exec expo install …` (agar versinya cocok dengan SDK) serta `@lokta/shared@workspace:*`. Metro harus bisa me-*resolve* `@lokta/shared`. Bila Metro gagal karena symlink pnpm, tambahkan `node-linker=hoisted` di `.npmrc` root, jalankan `pnpm install`, dan catat sebagai ruling. Pastikan juga `pnpm test` di root tetap hijau.
- [ ] **Step 2: Write the failing tests**
```ts
// i18n.test.ts
it('translates with variables and falls back to Indonesian', () => {
  setLanguage('id');
  expect(t('home.greeting', { name: 'Nilla' })).toBe('Halo, Nilla');
  setLanguage('en');
  expect(t('home.greeting', { name: 'Nilla' })).toBe('Hi, Nilla');
  expect(t('common.lokta_credit')).toBe('LOKTA Credit');
});
```
```tsx
// layout.test.tsx — renders the root layout with a FakeLoktaApi provider while signed out → shows the "Masuk" button
```
- [ ] **Step 3: Run** — `pnpm --filter @lokta/mobile test` · Expected: FAIL.
- [ ] **Step 4: Implement**.
- [ ] **Step 5: Run** — test PASS, `pnpm --filter @lokta/mobile typecheck` bersih, `pnpm --filter @lokta/mobile export:check` sukses.
- [ ] **Step 6: Commit** — `feat(mobile): scaffold Expo app with theme, i18n and Supabase client`

---

### Task 2: `LoktaApi` — tipe, Supabase, palsu, error, integration test

**Files:**
- Create: `src/api/types.ts`, `src/api/errors.ts`, `src/api/supabaseApi.ts`, `src/api/fakeApi.ts`
- Test: `src/api/errors.test.ts`, `src/api/fakeApi.test.ts`, `src/api/supabaseApi.integration.test.ts` (jest `testEnvironment: node`)

**Interfaces:**
- Produces (`types.ts`, ringkas — nama kolom mengikuti DB):
  ```ts
  export type Profile = { id: string; full_name: string | null; phone: string | null; address: string | null; avatar_url: string | null; language: 'id' | 'en'; role: 'customer' | 'courier' | 'admin' | 'device' };
  export type StationOption = StationStats & { name: string; type: string; availableTotal: number }; // StationStats from @lokta/shared
  export type Quote = { base_price: number; service_fee: number; discount: number; total: number; promo_valid: boolean };
  export type OrderSummary = { id: string; code: string; status: OrderStatus; size: CompartmentSize; shop_name: string | null; package_ref: string | null; total: number; reserved_until: string | null; ready_at: string | null; created_at: string; station: { id: string; name: string }; compartment: { number: number } | null };
  export type OrderDetail = OrderSummary & { items: { name: string; price: number; qty: number }[]; base_price: number; service_fee: number; discount: number; access_version: number; paid_at: string | null; picked_up_at: string | null };
  export type OrderEvent = { id: number; status: OrderStatus; description: string | null; location: string | null; created_at: string };
  export type AccessState = { status: OrderStatus; window_end: string | null; overdue: boolean; blocks_due: number; amount_due: number; access_version: number };
  export type AccessToken = { token: string; qr: string; expires_at: string; access_version: number };
  export type VerifyPinResult = { ok: true; ticket: string; expires_at: string } | { ok: false; error: 'invalid_pin'; attempts_left: number } | { ok: false; error: 'pin_locked'; locked_until: string } | { ok: false; error: 'pin_not_set' };
  export type PaymentMethod = 'lokta_credit' | 'dana' | 'gopay' | 'shopeepay';
  export type UnlockResult = { status: 'unlocking'; command_id: string; order_id: string; compartment_number: number } | { status: 'choose_order'; orders: { id: string; code: string; compartment_number: number; size: CompartmentSize }[] };
  export type AppNotification = { id: string; type: string; title: string; body: string | null; data: Record<string, unknown>; read_at: string | null; created_at: string };
  export class LoktaApiError extends Error { readonly code: string } // code = P0001 message or 'network' | 'invalid_credentials' | 'email_taken'
  export interface LoktaApi {
    signIn(email: string, password: string): Promise<void>;
    signUp(input: { fullName: string; email: string; phone: string; password: string }): Promise<void>;
    signOut(): Promise<void>;
    currentUserId(): Promise<string | null>;
    onAuthChange(cb: (userId: string | null) => void): () => void;
    getProfile(): Promise<Profile>;
    updateProfile(p: Partial<Pick<Profile, 'full_name' | 'phone' | 'address' | 'language'>>): Promise<void>;
    getBalance(): Promise<number>;
    topUp(amount: number): Promise<number>;
    verifyPin(pin: string): Promise<VerifyPinResult>;
    setPin(pin: string, ticket?: string): Promise<void>;
    stationOptions(size: CompartmentSize): Promise<StationOption[]>;
    quote(size: CompartmentSize, promo?: string): Promise<Quote>;
    createOrder(input: { stationId: string; size: CompartmentSize; packageRef: string; pickupWindow?: [string, string]; promo?: string }): Promise<OrderSummary>;
    payOrder(orderId: string, method: PaymentMethod, ticket?: string): Promise<void>;
    cancelOrder(orderId: string): Promise<void>;
    listOrders(): Promise<OrderSummary[]>;         // newest first
    getOrder(id: string): Promise<OrderDetail>;
    orderEvents(id: string): Promise<OrderEvent[]>; // oldest first
    accessState(orderId: string): Promise<AccessState>;
    issueAccessToken(orderId: string): Promise<AccessToken>;
    payOverdue(orderId: string, method: PaymentMethod, ticket?: string): Promise<{ amount: number; window_end: string; access_version: number }>;
    requestUnlock(stationId: string, code: string, orderId?: string): Promise<UnlockResult>;
    listNotifications(): Promise<AppNotification[]>; // newest first, max 100
    markNotificationRead(id: string): Promise<void>;
    subscribeUser(userId: string, h: { onOrderChange(orderId: string): void; onNotification(n: AppNotification): void }): () => void;
  }
  ```
- Produces (`errors.ts`): `errorMessage(e: unknown): string` — kode akses → `accessErrorCopy[code].title`; kode lain lewat `t('errors.<code>')` dengan kunci untuk `no_compartment_available`, `station_offline`, `reservation_expired`, `insufficient_balance`, `invalid_pin_ticket`, `promo_exhausted`, `qr_expired`, `no_eligible_order`, `invalid_status`, `nothing_due`, `invalid_credentials`, `email_taken`, `network`; selain itu `t('errors.unknown')`.
- `FakeLoktaApi` mengikuti pola `apps/web/src/device/fakeApi.ts`: state in-memory (profil, saldo, PIN `123456`, stasiun, order), `calls`, `failNext(method, error)`, `emitOrderChange(id)`, `emitNotification(n)`, `online = true` (bila false semua panggilan reject `LoktaApiError('network')`).

- [ ] **Step 1: Write the failing tests**
  - `errors.test.ts`: `errorMessage(new LoktaApiError('overdue_fee_unpaid'))` → `'Biaya penyimpanan tambahan belum dibayar'`; `'insufficient_balance'` → teks kamus id; error tak dikenal → `t('errors.unknown')`.
  - `fakeApi.test.ts`: `online=false` membuat panggilan reject `network`; `verifyPin('000000')` mengurangi `attempts_left`.
  - `supabaseApi.integration.test.ts` (dilewati bila stack tidak bisa dihubungi):
    - `customer@lokta.test` masuk; `getProfile().full_name === 'Nilla Agustin'`; `getBalance() === 150000`;
    - `stationOptions('S')` berisi 8 stasiun;
    - `createOrder` di MRT Fatmawati → `verifyPin('123456')` → `payOrder(…, 'lokta_credit', ticket)` → saldo berkurang sebesar total;
    - `listOrders()` memuat order baru dengan `station.name`;
    - `issueAccessToken` untuk `LKT000103` mengembalikan `qr` berawalan `LOKTA:A:lk_`;
    - `accessState` untuk `LKT000103` → `overdue:false`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**. `listOrders`/`getOrder` memakai `select('id, code, status, size, shop_name, package_ref, total, reserved_until, ready_at, created_at, station:stations(id, name), compartment:compartments(number)')`. `getOrder` menambah `items, base_price, service_fee, discount, access_version, paid_at, picked_up_at`. `subscribeUser` memakai satu channel dengan topik unik per koneksi (pelajaran Plan 2) untuk `orders` (filter `customer_id=eq.<uid>`) dan `notifications` (filter `user_id=eq.<uid>`), dan memakai `postgres_changes_options` atau gating ack seperti `apps/web/src/device/supabaseApi.ts`.
- [ ] **Step 4: Run** — `pnpm --filter @lokta/mobile test && pnpm db:reset && pnpm --filter @lokta/mobile test:integration` · Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add LoktaApi with Supabase and fake implementations`

---

### Task 3: Auth — Masuk, Daftar, gerbang sesi

**Files:**
- Create: `app/(auth)/login.tsx`, `app/(auth)/register.tsx`, `src/lib/ApiProvider.tsx` (`ApiProvider`, `useApi()`), `src/lib/useSession.ts`
- Modify: `app/_layout.tsx`
- Test: `app/__tests__/auth.test.tsx`

**Interfaces:**
- Produces: `useSession(): { status: 'loading' | 'signed_out' | 'signed_in'; userId: string | null }`. Layout root mengarahkan `signed_out` ke `/(auth)/login` dan `signed_in` ke `/(tabs)`.
- Login: email, password, tombol "Masuk", tautan "Belum punya akun? Daftar". Register: nama, email, no. telepon, password (min 8), konfirmasi password.
- Error: `invalid_credentials` → "Email atau password salah"; `email_taken` → "Email sudah terdaftar"; password tidak cocok → "Konfirmasi password tidak sama" (validasi lokal, tanpa panggilan API).

- [ ] **Step 1: Write the failing tests** — (render dengan `FakeLoktaApi` + router test util `expo-router/testing-library` `renderRouter`)
  - masuk sukses → layar Home tampil (`Halo, Nilla`);
  - password salah → pesan error tampil dan tetap di login;
  - daftar dengan konfirmasi beda → pesan lokal, `signUp` tidak dipanggil;
  - daftar sukses → masuk ke Home;
  - `onAuthChange(null)` (sesi berakhir) → kembali ke login.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add login, registration and session gate`

---

### Task 4: Tab shell, Home Dashboard, Profile & atur PIN

**Files:**
- Create: `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/profile.tsx`, `app/set-pin.tsx`, `src/components/{Header,Card,Button,OrderCard,StatusBadge,EmptyState}.tsx`
- Test: `app/__tests__/home.test.tsx`, `app/__tests__/profile.test.tsx`

**Interfaces:**
- Consumes: `getProfile`, `getBalance`, `listOrders`, `stationOptions`, `updateProfile`, `setPin`, `verifyPin`, `signOut`; `rankStations` + `orderTab` dari `@lokta/shared`.
- Home (belum ada mockup → mengikuti gaya Lampiran 8):
  - sapaan `Halo, {name}`;
  - kartu saldo `LOKTA Credit` (`Rp150.000`, format `id-ID`);
  - **Paket aktif**: order dengan `orderTab` `in_transit`/`pick_up`, maksimal 3 `OrderCard` (tombol "Tampilkan QR" untuk `ready_for_pickup`);
  - **Rekomendasi loker**: top-1 `rankStations` untuk ukuran `S` dari lokasi pengguna (atau default Jakarta Selatan `-6.2615, 106.8106`);
  - tombol besar "Kirim Paket" → Maps.
- Tabs: Home, Maps, Scan (tombol tengah bulat navy, ikon QR), Orders, Profile.
- Profile:
  - kartu nama/email + edit;
  - nama, telepon, alamat;
  - menu Notifikasi, Keamanan (atur/ubah PIN), Bahasa (ID/EN, simpan via `updateProfile({language})` + `setLanguage`), Laporkan Masalah (mailto placeholder), Keluar.
- `set-pin`: PIN baru 2× (harus sama); bila sudah punya PIN, minta PIN lama dulu → `verifyPin` → tiket → `setPin(baru, tiket)`.

- [ ] **Step 1: Write the failing tests** — Home menampilkan sapaan, saldo terformat `Rp150.000`, order `ready_for_pickup` di "Paket aktif" dengan tombol "Tampilkan QR", rekomendasi stasiun teratas. Profile: ganti bahasa ke EN → `Hi, Nilla` setelah kembali ke Home; ubah PIN dengan PIN lama salah → "PIN salah, sisa 4 percobaan"; Keluar → login.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add tab shell, home dashboard and profile`

---

### Task 5: Maps + AI Locker Advisor + Check Lockers

**Files:**
- Create: `app/(tabs)/maps.tsx`, `app/station/[id].tsx`, `src/features/stations/{useRankedStations.ts,StationMap.tsx,StationMap.web.tsx}`
- Test: `src/features/stations/useRankedStations.test.ts`, `app/__tests__/maps.test.tsx`

**Interfaces:**
- Produces:
  - `useRankedStations(size: CompartmentSize, user: LatLng | null): { stations: (StationOption & { score?: StationScore })[]; recommended: StationScore[]; loading: boolean }` — memanggil `stationOptions(size)` lalu `rankStations(user ?? DEFAULT_LOCATION, …)`. Daftar diurutkan: rekomendasi dulu (skor menurun), lalu sisanya berdasarkan jarak.
  - Label alasan (`AdvisorReason` → teks): `nearest` "Terdekat", `many_available` "Banyak loker kosong", `almost_full` "Hampir penuh", `no_incident` "Tanpa insiden 30 hari", `offline` "Offline", `no_size` "Ukuran tidak tersedia".
  - `StationMap` (native, `react-native-maps`, pin per stasiun dengan warna navy dan hijau untuk rekomendasi #1). `StationMap.web.tsx` menampilkan daftar (tanpa peta).
  - Maps: bottom sheet daftar stasiun (nama, jarak `450 m`/`1,2 km`, `Tersedia: 5 loker`, badge alasan), pencarian nama, filter ukuran S/M/L. Tap stasiun → `station/[id]`.
  - Check Lockers: stasiun terpilih + tombol "Ganti"; ketersediaan per ukuran (S/M/L dengan dimensi dari `SIZE_INFO`); tombol "Pilih Loker" → `send/[stationId]?size=`. Stasiun offline → tombol mati + "Stasiun sedang offline".
  - Izin lokasi (`expo-location`) diminta saat masuk Maps; ditolak → lokasi default + banner "Lokasi tidak diizinkan — menampilkan sekitar Jakarta Selatan".
- [ ] **Step 1: Write the failing tests** — `useRankedStations` dengan fake (3 stasiun: dekat, jauh, offline) → `recommended[0]` stasiun dekat dan reasons memuat `nearest`; offline tetap di daftar tetapi tanpa rekomendasi. Maps: izin ditolak → banner; pencarian "Cipete" hanya menyisakan Cipete; tap → Check Lockers menampilkan `Small 30 × 20 × 10 cm`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS; `export:check` sukses (web memakai fallback).
- [ ] **Step 5: Commit** — `feat(mobile): add station map with locker advisor and availability`

---

### Task 6: Send Package, Pembayaran (PIN tiket) & Status

**Files:**
- Create: `app/send/[stationId].tsx`, `app/pay/[orderId].tsx`, `app/pay-status/[orderId].tsx`, `src/features/payment/{countdown.ts,PinPad.tsx,usePinPayment.ts}`
- Test: `src/features/payment/countdown.test.ts`, `src/features/payment/usePinPayment.test.ts`, `app/__tests__/payment.test.tsx`

**Interfaces:**
- Produces:
  - `formatCountdown(msLeft: number): string` → `'14:59'`, `'00:00'` untuk ≤ 0; `formatRupiah(n: number): string` → `'Rp12.000'`.
  - `usePinPayment(pay: (ticket?: string) => Promise<void>)` → `{ state: 'idle' | 'need_pin' | 'paying' | 'done' | 'error'; pinError: string | null; submitPin(pin: string): Promise<void>; payWithoutPin(): Promise<void> }`:
    - `submitPin` → `verifyPin`; kalau gagal → `pinError` dengan teks "PIN salah, sisa {n} percobaan" / "PIN terkunci sampai {HH:mm}" / "Atur PIN dulu di Profil";
    - kalau berhasil → `pay(ticket)`; `invalid_pin_ticket` → kembali `need_pin` dengan pesan "Sesi PIN berakhir, masukkan lagi";
    - selama `paying` panggilan berikutnya diabaikan (tahan tekan ganda).
  - `PinPad({ onComplete, error })` — 6 titik + keypad 0–9 + hapus (mockup Payment).
  - Send Package (mockup "Send Package"): Package ID/resi (wajib), ukuran S/M/L (kartu dengan dimensi & contoh), waktu ambil (opsional, pilihan cepat "Hari ini"/"Besok"), kode promo + "Terapkan" (`quote`), total. Tombol "Lanjut ke Pembayaran" → `createOrder` → `pay/[orderId]`.
  - Pembayaran (mockup "Payment"):
    - ID order, total, hitung mundur dari `reserved_until`, rincian (biaya loker, layanan, diskon);
    - metode: LOKTA Credit (saldo), Dana, GoPay, ShopeePay;
    - "Bayar Sekarang": LOKTA Credit → PinPad; e-wallet → layar "Mengalihkan ke {Dana}…" 1,5 detik lalu `payOrder`;
    - saldo kurang → tombol "Isi Saldo" (`topUp`, pilihan 50.000/100.000/200.000);
    - waktu habis → tombol bayar mati + "Waktu pembayaran habis" + "Pesan ulang" (kembali ke Send Package dengan isian sebelumnya);
    - "Batalkan" → `cancelOrder` → kembali ke Maps.
  - Status (mockup "Payment Status"): centang, "Pembayaran Berhasil!", "What's Next?" (2 poin), "Lihat Detail" → `order/[id]`, "Kembali ke Beranda".
- [ ] **Step 1: Write the failing tests**
```ts
expect(formatCountdown(899_000)).toBe('14:59'); expect(formatCountdown(-5)).toBe('00:00');
expect(formatRupiah(412000)).toBe('Rp412.000');
// usePinPayment: wrong PIN → pinError 'PIN salah, sisa 4 percobaan'; locked → 'PIN terkunci sampai 10:15';
// pay rejects invalid_pin_ticket → state need_pin + 'Sesi PIN berakhir, masukkan lagi'; two submitPin calls while paying → pay called once
```
  Layar: alur lengkap dengan fake (isi resi → M → promo LOKTA20 menampilkan diskon → lanjut → PIN 123456 → status berhasil); waktu habis (fake `reserved_until` lewat) → tombol mati + "Pesan ulang"; saldo kurang → "Isi Saldo" lalu bayar berhasil.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add send package flow with PIN-ticket payment`

---

### Task 7: My Orders & Order Detail (realtime)

**Files:**
- Create: `app/(tabs)/orders.tsx`, `app/order/[id].tsx`, `src/lib/realtime.ts` (`useUserRealtime()`)
- Test: `app/__tests__/orders.test.tsx`

**Interfaces:**
- Produces:
  - `useUserRealtime()` — dipasang di layout tabs; `onOrderChange(id)` meng-invalidate `['orders']` dan `['order', id]`; `onNotification` meng-invalidate `['notifications']` dan menampilkan notifikasi lokal (`expo-notifications` `scheduleNotificationAsync({ content: { title, body }, trigger: null })`, setelah izin).
  - My Orders (mockup): tab **Semua / Dalam Perjalanan / Siap Diambil / Selesai** dengan badge jumlah (`orderTab`). Kartu: toko/resi, ID paket, tanggal, asal→stasiun, jam ambil, nomor loker, badge status (`ORDER_STATUS_LABEL`). Order `pending_payment` → tombol "Lanjutkan Bayar".
  - Order Detail (mockup):
    - produk (`items`), total & metode, stasiun & nomor loker;
    - **timeline** `orderEvents` (terbaru di atas);
    - tombol sesuai status:
      - `ready_for_pickup` → "Tampilkan QR";
      - `overdue` → "Bayar Biaya Penyimpanan";
      - `pending_payment` → "Lanjutkan Bayar";
      - `in_transit|awaiting_dropoff` → info "Menunggu kurir".
    - Peta live tracking ada di Plan 5; di sini cukup timeline.
- [ ] **Step 1: Write the failing tests** — badge jumlah tab sesuai data fake (6 order seed: 2 in transit, 2 pick up, 1 completed, 1 expired → Semua 6); detail `overdue` menampilkan tombol bayar; `emitOrderChange` setelah status fake berubah ke `ready_for_pickup` → kartu pindah ke tab Siap Diambil tanpa refresh manual.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add my orders and order detail with realtime updates`

---

### Task 8: QR Akses (Mode 2), cache offline, share, bayar overdue

**Files:**
- Create: `app/qr/[id].tsx`, `app/overdue/[id].tsx`, `src/features/access/{qrCache.ts,useAccessQr.ts,shareQr.ts}`
- Test: `src/features/access/qrCache.test.ts`, `src/features/access/useAccessQr.test.ts`, `app/__tests__/qr.test.tsx`

**Interfaces:**
- Produces:
  - `qrCache`: `save(orderId: string, t: AccessToken): Promise<void>`, `load(orderId): Promise<AccessToken | null>` (null bila `expires_at` lewat), `clear(orderId)`. Disimpan di `expo-secure-store` dengan kunci `lokta.qr.<orderId>`. Token tidak pernah ditulis ke log.
  - `useAccessQr(orderId)` → `{ kind: 'loading' } | { kind: 'qr'; token: AccessToken; source: 'live' | 'cache' } | { kind: 'overdue'; amountDue: number; blocksDue: number } | { kind: 'not_ready' } | { kind: 'done' } | { kind: 'offline_no_cache' }`. Logika:
    1. tampilkan cache dulu bila ada (`source:'cache'`);
    2. coba `accessState`. Gagal `network` → tetap di cache (atau `offline_no_cache`);
    3. `overdue` → `clear` cache → `{kind:'overdue'}`;
    4. status `completed|picked_up` → `done`; bukan `ready_for_pickup|overdue` → `not_ready`;
    5. cache kosong **atau** `cache.access_version !== state.access_version` → `issueAccessToken` → `save` → `{kind:'qr', source:'live'}`.
  - `shareQr(token: AccessToken, orderCode: string)` — QR dirender ke PNG (`react-native-qrcode-svg` `toDataURL`), ditulis ke `FileSystem.cacheDirectory`, lalu dibagikan dengan `Sharing.shareAsync`. Pesan: "Tunjukkan QR ini di kiosk LOKTA {stasiun} untuk mengambil paket {code}".
  - Layar QR (mockup "Your Package is Ready!"):
    - judul "Paket Anda siap diambil!", QR besar, "Tunjukkan QR ini ke pemindai di loker";
    - detail paket: stasiun, nomor loker, berlaku sampai `HH:mm, dd MMM`;
    - tombol "Bagikan";
    - label kecil "Ditampilkan dari penyimpanan perangkat" bila `source:'cache'`;
    - hanya bila `__DEV__`: teks QR (`token.qr`) yang bisa dipilih/disalin di bawah QR, untuk demo dengan input manual simulator (Task 11);
    - `overdue` → kartu peringatan merah `accessErrorCopy.overdue_fee_unpaid` + rincian "{blocks} × 12 jam = Rp{amount}" + tombol "Bayar Rp{amount}" → `overdue/[id]`.
  - Layar overdue: rincian biaya + metode + `usePinPayment(pay = payOverdue)` → sukses → `clear` cache → kembali ke QR (otomatis terbit QR baru) + toast "QR baru tersedia".
  - Realtime `onOrderChange` untuk order ini memicu ulang `useAccessQr`. Order `completed` → layar "Paket sudah diambil".
- [ ] **Step 1: Write the failing tests**
```ts
// useAccessQr
it('shows the cached QR when offline', async () => { /* cache v1 + fake.online=false → { kind:'qr', source:'cache' } */ });
it('refuses a stale cached QR once the order is overdue', async () => { /* cache v1, accessState overdue → kind 'overdue', cache cleared */ });
it('issues a new QR when the access version changed', async () => { /* cache v1, state v2 → issueAccessToken called, source 'live', cache v2 */ });
it('reuses the cached QR when it is still current', async () => { /* cache v1, state v1 → issueAccessToken not called */ });
it('offline without cache says so', async () => { /* → offline_no_cache */ });
// qrCache: expired entries load as null
```
  Layar: QR `ready_for_pickup` menampilkan QR (value `LOKTA:A:…`) + "Bagikan" memanggil `shareQr` (dimock); overdue → tombol "Bayar Rp2.000" → PIN → QR baru tampil; tekan bayar dua kali → `payOverdue` sekali.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): show offline-capable access QR, share it and pay overdue storage`

---

### Task 9: Scan kamera (Mode 1, cadangan customer)

**Files:**
- Create: `app/(tabs)/scan.tsx`, `src/features/scan/useUnlockStatus.ts`
- Test: `app/__tests__/scan.test.tsx`

**Interfaces:**
- Consumes: `parseLoktaQr` (shared), `requestUnlock`, `getOrder`, realtime `onOrderChange`.
- Produces:
  - Layar Scan:
    - segmen atas: **"Tampilkan QR saya"** (default; daftar order `ready_for_pickup`, tap → `qr/[id]`) dan **"Pindai loker"**;
    - "Pindai loker" memakai `CameraView` (`barcodeScannerSettings: { barcodeTypes: ['qr'] }`) dengan bingkai bidik, teks "Arahkan kamera ke QR di layar loker", tombol senter, getar saat QR terbaca (`expo-haptics`);
    - fallback input kode manual 6 karakter.
  - Penanganan hasil pindai:
    - QR stasiun → `requestUnlock(stationId, nonce)`;
    - QR akses (`LOKTA:A:`) → info "Ini QR akses — tunjukkan ke pemindai di loker";
    - kode manual → stasiun dipilih dari order siap diambil (bila >1 stasiun, pilih dulu);
    - `choose_order` → lembar pilih order.
  - `useUnlockStatus(orderId)` → `'opening' | 'open' | 'done'` berdasarkan status order via realtime (`completed` → done). Ada timeout 60 detik → "Pintu belum ditutup? Tutup pintu loker setelah mengambil paket".
  - Error (`errorMessage`): `qr_expired` → "Kode sudah berganti, pindai ulang"; `overdue_fee_unpaid` → kartu bayar (seperti Task 8); izin kamera ditolak → penjelasan + tombol "Buka Pengaturan" + input manual tetap bisa dipakai.
- [ ] **Step 1: Write the failing tests** (mock `expo-camera`: `useCameraPermissions` + komponen `CameraView` yang mengekspos `onBarcodeScanned`)
  - pindai `encodeStationQr(MRT Fatmawati, 'n1')` → `requestUnlock` dipanggil → "Loker #1 terbuka";
  - `choose_order` → lembar pilih → pilih → panggil ulang dengan `orderId`;
  - `overdue_fee_unpaid` → kartu bayar;
  - izin ditolak → input manual tersedia;
  - QR akses dipindai → info, tanpa panggilan API;
  - kamera membaca QR yang sama 3× dalam 1 detik → `requestUnlock` sekali.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add camera scan fallback for opening lockers`

---

### Task 10: Notifikasi in-app

**Files:**
- Create: `app/notifications.tsx`, `src/features/notifications/group.ts`
- Modify: `app/(tabs)/index.tsx` (ikon lonceng + badge belum dibaca di header Home)
- Test: `src/features/notifications/group.test.ts`, `app/__tests__/notifications.test.tsx`

**Interfaces:**
- Produces:
  - `groupByDay(items: AppNotification[], now: Date): { title: string; items: AppNotification[] }[]` → judul "Hari ini, 26 November 2026", "Kemarin", lalu `dd MMMM yyyy`.
  - Layar (mockup "Notification"): kartu dengan ikon per `type` (`promo` ungu, `ready_for_pickup` kuning, `payment_success`/`overdue_paid` hijau, `storage_overdue` merah, lainnya biru), judul, isi, waktu relatif ("10 menit lalu"). Tap → `markNotificationRead` lalu navigasi ke `data.order_id` (QR bila `ready_for_pickup`/`overdue_paid`, detail selain itu).
  - Badge Home = jumlah `read_at === null`.
- [ ] **Step 1: Write the failing tests** — `groupByDay` dengan 3 item (hari ini, kemarin, 3 hari lalu) → 3 grup dengan judul tepat; layar: tap notifikasi `ready_for_pickup` → `markNotificationRead` + navigasi ke QR; badge berkurang.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): add in-app notifications`

---

### Task 11: README, verifikasi end-to-end, checklist HP

**Files:**
- Create: `apps/mobile/README.md`
- Modify: root `package.json` (`dev:mobile`), `.claude/launch.json` (konfigurasi `mobile-web`, port 8081)

- [ ] **Step 1: README**:
  - menjalankan di HP (Expo Go, satu Wi-Fi, `EXPO_PUBLIC_SUPABASE_URL=http://<IP-LAN>:54321`, cek firewall Windows untuk port 54321);
  - menjalankan di web (`pnpm --filter @lokta/mobile web`);
  - akun demo;
  - **skrip demo bersama simulator**: Send Package → bayar → (kurir via SQL/Mode 1) drop → notifikasi "siap diambil" → QR → tempel/pindai di simulator → ambil → selesai; lalu skenario overdue → bayar → QR baru.
- [ ] **Step 2: Jalankan semua** — `pnpm test`, `pnpm --filter @lokta/mobile typecheck`, `pnpm --filter @lokta/mobile export:check`, `pnpm db:reset && pnpm --filter @lokta/mobile test:integration` · Expected: semua hijau.
- [ ] **Step 3: Verifikasi di browser pane** (Expo web + simulator di tab lain):
  1. masuk sebagai customer;
  2. Maps (fallback daftar) → MRT Fatmawati → Send Package M → bayar PIN `123456` → status berhasil;
  3. kurir membuka & drop lewat SQL + simulator → notifikasi in-app "Paket siap diambil" muncul tanpa refresh;
  4. buka QR → salin nilai QR (tampilkan teks QR di mode dev) → tempel di simulator → loker terbuka → ambil → order "Selesai" di app;
  5. overdue: mundurkan `ready_at` → buka QR → kartu bayar → bayar → QR baru → simulator menerima.

  Expected: setiap langkah sesuai; catat screenshot kunci.
- [ ] **Step 4: Checklist HP untuk user** (di README): kamera Mode 1 memindai QR kiosk di layar laptop; QR Mode 2 dipindai webcam simulator; mode pesawat → QR tetap tampil dari cache; share QR ke WhatsApp.
- [ ] **Step 5: Commit** — `docs(mobile): add run guide, demo script and device checklist`

---

## Definition of Done (Plan 3b)

- `pnpm test`, typecheck mobile, `export:check`, dan integration test mobile hijau.
- Demo web end-to-end bersama simulator berjalan seperti Task 11 Step 3.
- Checklist HP tersedia untuk dijalankan user dengan Expo Go (kamera, offline QR, share).
- 11 commit conventional (satu per task).
