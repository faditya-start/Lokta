# LOKTA Plan 5a — Live tracking & Mock E-commerce

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Penerima bisa melihat paketnya bergerak, dan paket bisa lahir dari belanja online:
1. kurir yang sedang membawa paket mengirim posisi GPS dari app (KUR-5);
2. detail order customer menampilkan **Lacak paket**: peta rute (penjual → titik perjalanan → posisi kurir → stasiun), perkiraan tiba, dan timeline (TRK-3);
3. saat paket sudah di loker, detail order menampilkan suhu kompartemen (TRK-6);
4. toko contoh di web (`/shop`) dengan checkout **LOKTA Station Pickup**: pilih stasiun dengan rekomendasi AI, login akun LOKTA, order langsung lunas (ECO-1, ECO-2);
5. tombol **Simulasikan perjalanan paket** di halaman pesanan toko memajukan paket Penjual → Sortir → Transit Hub → menuju stasiun (ECO-3).

**Architecture:**
- Posisi kurir disimpan satu baris per kurir di `courier_locations` (tanpa akses tabel langsung). Customer membacanya hanya lewat RPC `order_tracking(order)`, dan hanya untuk ordernya sendiri yang `in_transit` dengan posisi segar (≤ 10 menit).
- Titik perjalanan memakai kolom `order_events.lat/lng` yang sudah ada. Checkout toko menulis titik penjual; simulasi perjalanan menulis titik sortir/transit/menuju stasiun.
- Order toko dibuat oleh RPC `ecommerce_checkout` (memakai `create_order` yang ada, lalu langsung lunas karena dibayar di toko).
- Mobile: hook pelapor lokasi di mode kurir (`expo-location`, foreground). Peta pelacakan memakai `react-native-maps` di native dan skema SVG di web (tanpa tile eksternal).
- Web: aplikasi `apps/web` yang sama. Path `/shop` merender `ShopApp` (tanpa gerbang role; login customer terjadi di checkout).

**Tech Stack:** Postgres/Supabase (migration + pgTAP), Expo SDK 58 (`expo-location` ~58.0.22, `react-native-maps` 1.29.11, `react-native-svg` sudah ada untuk QR), React 19 + Vite + vitest, `@lokta/shared` (`haversineKm`, `rankStations`).

**Spec:** [`prd.md`](../../../prd.md) §7.4 TRK-2/3/6, §7.6 KUR-5, §8.2 ECO-1..3, §9 (advisor) · Roadmap: [`2026-11-26-lokta-roadmap.md`](2026-11-26-lokta-roadmap.md) · Plan 5b menyusul: sensor simulator SIM-7..9, sisa ADM-7, peta admin, minor 4b, skrip demo akhir.

## Global Constraints

- Posisi kurir: lat −90..90, lng −180..180 (selain itu `invalid_location`), hanya role `courier`. Disimpan sebagai satu baris terbaru per kurir; tidak ada riwayat jejak.
- `order_tracking` hanya untuk customer pemilik order atau admin (selain itu `forbidden`). Posisi kurir hanya dikembalikan bila order `in_transit`, punya `courier_id`, dan `updated_at` ≥ now() − **10 menit**; selain itu `courier: null`.
- Perkiraan tiba = jarak garis lurus kurir → stasiun ÷ **25 km/jam**, dibulatkan ke atas per menit, minimal 1.
- App kurir mengirim posisi paling sering tiap **15 detik** atau **50 m**, hanya saat app terbuka dan kurir punya tugas `in_transit` miliknya. Izin lokasi ditolak tidak menghalangi tugas lain.
- Toko contoh: nama **"Toko Contoh LOKTA"**, produk dummy generik, **tidak meniru merek/tampilan marketplace mana pun** (PRD ECO-1). Ukuran paket dari jumlah barang: 1 → S, 2–3 → M, ≥ 4 → L.
- `ecommerce_checkout` hanya untuk customer; order `source = 'ecommerce'`, langsung `awaiting_dropoff` dengan `paid_at = now()`, tanpa reservasi kedaluwarsa, tanpa memotong LOKTA Credit.
- Titik perjalanan demo (tetap): Penjual "Gudang Penjual, BSD City" (−6.3017, 106.6527); "Pusat Sortir, Tangerang" (−6.2265, 106.6630); "Transit Hub, Jakarta Selatan" (−6.2615, 106.8106); "Menuju <stasiun>" = 70 % dari Transit Hub ke stasiun.
- `ecommerce_advance` hanya untuk order `ecommerce` milik pemanggil, status `awaiting_dropoff|in_transit`; tiap panggilan menambah tepat satu titik; setelah titik "Menuju stasiun" → `journey_complete`. Langkah pertama mengubah status ke `in_transit` dan memberi notifikasi `in_transit`.
- Teks app Bahasa Indonesia + Inggris (kunci baru wajib di `en.ts`). Teks web Bahasa Indonesia di `copy.ts`.
- Setiap task diakhiri commit Conventional Commits dengan trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Customer lain, kurir, atau order yang belum/sudah tidak `in_transit`** → `order_tracking` tidak pernah memuat posisi kurir; customer lain → `forbidden`. → Task 1.
2. **Posisi kurir basi (> 10 menit)** → tidak tampil sebagai titik lama; app menulis "Posisi kurir belum tersedia" dan perkiraan tiba disembunyikan. → Task 1, Task 4.
3. **Izin lokasi kurir ditolak atau perangkat web tanpa geolokasi** → Tugas tetap jalan, satu catatan "Lokasi tidak dibagikan" dengan tombol izinkan, tidak ada error berulang. → Task 3.
4. **Checkout toko ke stasiun offline atau tanpa kompartemen ukuran itu** → pesan jelas, tidak ada order, keranjang tetap. → Task 2 (RPC memakai error `create_order`), Task 5.
5. **"Simulasikan perjalanan" ditekan cepat berkali-kali atau setelah titik terakhir** → satu titik per panggilan (baris order dikunci), setelah titik terakhir pesan "Paket sudah menuju stasiun — tunggu kurir", tidak ada titik ganda. → Task 2, Task 5.

---

## File Structure

```
supabase/migrations/
  20261127000015_courier_location.sql     # courier_locations, courier_update_location, order_tracking
  20261127000016_ecommerce.sql            # ecommerce_checkout, ecommerce_advance
supabase/tests/database/17_tracking.test.sql  18_ecommerce.test.sql
packages/shared/src/tracking.ts (+ tracking.test.ts)   # OrderTracking, etaMinutes, routePoints, sizeForItemCount
apps/mobile/src/
  api/{types,supabaseApi,fakeApi}.ts               # orderTracking, courierUpdateLocation
  features/courier/useLocationReporting.ts         # foreground watch → courierUpdateLocation
  features/tracking/{TrackingMap.tsx,TrackingMap.web.tsx,TrackingCard.tsx}
  app/(app)/(courier)/_layout.tsx, tasks.tsx       # hook + catatan izin
  app/(app)/order/[id].tsx                         # Lacak paket + suhu
apps/web/src/
  main.tsx                                         # /shop → ShopApp
  shop/{ShopApp.tsx,catalog.ts,shopApi.ts,fakeShopApi.ts,types.ts}
  shop/pages/{CatalogPage,CheckoutPage,OrderPage}.tsx
```

---

### Task 1: Posisi kurir dan RPC pelacakan

**Files:**
- Create: `supabase/migrations/20261127000015_courier_location.sql`, `supabase/tests/database/17_tracking.test.sql`, `packages/shared/src/tracking.ts`, `packages/shared/src/tracking.test.ts`
- Modify: `packages/shared/src/index.ts`, `packages/shared/src/database.types.ts` (`pnpm db:types`), `supabase/README.md`

**Interfaces:**
- Produces (SQL):
  - Tabel `courier_locations (courier_id uuid pk references profiles on delete cascade, lat float8 not null, lng float8 not null, accuracy_m numeric, updated_at timestamptz not null default now())`, RLS aktif, `revoke all` dari `anon, authenticated`.
  - `courier_update_location(p_lat float8, p_lng float8, p_accuracy numeric default null) returns void` — upsert baris kurir pemanggil.
  - `order_tracking(p_order uuid) returns jsonb` →
    `{status, station: {id, name, lat, lng}, waypoints: [{label, lat, lng, at}] (order_events dengan lat/lng, urut waktu), courier: {lat, lng, updated_at} | null, compartment: {number, temperature_c} | null}` — `compartment` hanya saat `ready_for_pickup|overdue`.
- Produces (`@lokta/shared` `tracking.ts`):
  - Tipe `OrderTracking` (bentuk persis di atas; timestamp `string`).
  - `etaMinutes(from: LatLng, to: LatLng, speedKmh = 25): number` — `max(1, ceil(haversineKm/speed×60))`.
  - `routePoints(t: OrderTracking): { kind: 'waypoint' | 'courier' | 'station'; label: string; lat: number; lng: number }[]` — waypoint berurutan, lalu kurir (bila ada), lalu stasiun.
  - `sizeForItemCount(n: number): CompartmentSize` — 1 → S, 2–3 → M, ≥ 4 → L (n < 1 → S).
- [ ] **Step 1: Write the failing tests**
  - pgTAP `17_tracking.test.sql` (fixture: stasiun, customer A & B, kurir K, order A `in_transit` dibawa K dengan 2 event berkoordinat, order A2 `ready_for_pickup` di kompartemen bersuhu 30.5):
    - K `courier_update_location(-6.27, 106.80)` → satu baris; panggilan kedua memperbarui baris yang sama (count tetap 1);
    - `lat = 95` → `invalid_location`; customer memanggil → `forbidden`;
    - A `order_tracking(order A)`: `courier ->> 'lat'` = `-6.27`, `jsonb_array_length(waypoints)` = 2 urut waktu, `station ->> 'name'` benar, `compartment` null;
    - mundurkan `updated_at` 11 menit → `courier` null;
    - A `order_tracking(order A2)` → `courier` null, `compartment ->> 'temperature_c'` = `30.5`;
    - B `order_tracking(order A)` → `forbidden`; K (kurir) → `forbidden`; admin → berhasil;
    - customer tidak bisa `select` dari `courier_locations` (`42501`).
  - vitest `tracking.test.ts`: `etaMinutes` jarak ~5,2 km → `13`; jarak 0 → `1`; `routePoints` mengurutkan waypoint → kurir → stasiun dan melewati kurir bila `null`; `sizeForItemCount(1/2/3/4/0)` → `S/M/M/L/S`.
- [ ] **Step 2: Run** `pnpm db:test` dan `pnpm --filter @lokta/shared test` — Expected: FAIL.
- [ ] **Step 3: Implement**, `pnpm db:types`, README (RPC + kode `invalid_location`).
- [ ] **Step 4: Run** perintah yang sama — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(db): share courier positions for live tracking`

---

### Task 2: RPC checkout toko dan simulasi perjalanan

**Files:**
- Create: `supabase/migrations/20261127000016_ecommerce.sql`, `supabase/tests/database/18_ecommerce.test.sql`
- Modify: `supabase/README.md`, `packages/shared/src/database.types.ts`

**Interfaces:**
- Consumes: `create_order(p_station, p_size, p_package_ref, p_pickup_window, p_promo, p_source, p_shop_name, p_items)` (ada; error `station_offline`, `no_compartment_available`, `station_not_found` diteruskan apa adanya).
- Produces:
  - `ecommerce_checkout(p_station uuid, p_size compartment_size, p_shop_name text, p_items jsonb, p_package_ref text) returns orders` — `create_order(..., p_source => 'ecommerce', ...)`, lalu `status = 'awaiting_dropoff'`, `paid_at = now()`, `reserved_until = null`; event `awaiting_dropoff` "Paid at <shop>" berlokasi penjual (label + lat/lng Global Constraints); notifikasi customer `payment_success` "Payment received". Item kosong → `invalid_items`.
  - `ecommerce_advance(p_order uuid) returns order_events` — mengunci baris order (`for update`); menambah titik berikutnya: (1) Pusat Sortir → status `in_transit` + event + notifikasi `in_transit`; (2) Transit Hub; (3) "Menuju <stasiun>" (70 %); setelah (3) → `journey_complete`. Bukan order sendiri → `forbidden`; bukan `ecommerce` atau status lain → `invalid_status`.
- [ ] **Step 1: Write the failing tests** (`18_ecommerce.test.sql`):
  - checkout ke stasiun online → order `source = 'ecommerce'`, `status = 'awaiting_dropoff'`, `paid_at` terisi, `reserved_until` null, kompartemen `reserved`, saldo wallet tidak berubah, 1 event berkoordinat penjual;
  - checkout ke stasiun offline → `station_offline`, tidak ada order baru; `p_items = '[]'` → `invalid_items`;
  - `ecommerce_advance` 3× → status `in_transit` setelah langkah 1, total 4 event berkoordinat, label ketiga "Transit Hub, Jakarta Selatan", titik keempat lat di antara Transit Hub dan stasiun; panggilan ke-4 → `journey_complete` dan jumlah event tetap 4;
  - langkah 1 membuat 1 notifikasi `in_transit` untuk customer;
  - customer lain → `forbidden`; order `source = 'app'` → `invalid_status`; kurir memanggil checkout → `forbidden`;
  - setelah langkah 1 order ini tetap bisa ditaruh kurir tanpa `courier_pickup`: fixture memberi stasiun `current_nonce` berlaku, dan `request_unlock(stasiun, nonce, order)` sebagai kurir mengembalikan `status = 'unlocking'` (order `in_transit` yang belum diklaim).
- [ ] **Step 2: Run** `pnpm db:test` — Expected: FAIL.
- [ ] **Step 3: Implement**, `pnpm db:types`, README (RPC + kode `invalid_items`, `journey_complete`).
- [ ] **Step 4: Run** `pnpm db:test` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(db): add shop checkout and a simulated parcel journey`

---

### Task 3: App kurir mengirim posisi

**Files:**
- Create: `apps/mobile/src/features/courier/useLocationReporting.ts`
- Modify: `apps/mobile/src/api/{types,supabaseApi,fakeApi}.ts`, `apps/mobile/src/app/(app)/(courier)/_layout.tsx`, `apps/mobile/src/app/(app)/(courier)/tasks.tsx`, `apps/mobile/src/i18n/{id,en}.ts`, `apps/mobile/jest.setup.tsx` (mock `expo-location` bila belum)
- Test: `apps/mobile/__tests__/courier-location.test.tsx`

**Interfaces:**
- Consumes: RPC Task 1.
- Produces:
  - `LoktaApi.courierUpdateLocation(lat: number, lng: number, accuracy?: number): Promise<void>`; `FakeLoktaApi` menyimpan `lastCourierLocation`.
  - `useLocationReporting(active: boolean): { status: 'off' | 'sharing' | 'denied' | 'unavailable'; requestPermission(): Promise<void> }` — saat `active`: minta izin foreground (`Location.requestForegroundPermissionsAsync`), lalu `Location.watchPositionAsync({ accuracy: Balanced, timeInterval: 15000, distanceInterval: 50 }, cb)` → `courierUpdateLocation`. Gagal kirim jaringan diabaikan (posisi berikutnya akan dicoba). Membersihkan subscription saat `active` false atau unmount.
  - `active` = kurir punya minimal satu tugas `in_transit` dengan `courier_id` = dirinya (dari query `courierTasks`).
  - Tugas: baris status di atas daftar — `sharing` → "Lokasi dibagikan ke penerima", `denied` → "Lokasi tidak dibagikan" + tombol **Izinkan lokasi**, `unavailable` → "Lokasi tidak tersedia di perangkat ini".
- [ ] **Step 1: Write the failing tests** (mock `expo-location`: izin dapat diatur, `watchPositionAsync` menyimpan callback):
  - kurir dengan tugas `in_transit` miliknya → izin diminta, callback posisi (-6.27, 106.80) → `courierUpdateLocation(-6.27, 106.80, <accuracy>)`, teks "Lokasi dibagikan ke penerima";
  - kurir tanpa tugas `in_transit` → `watchPositionAsync` tidak dipanggil;
  - izin ditolak → "Lokasi tidak dibagikan" dan tombol **Izinkan lokasi**; tugas tetap tampil dan "Sudah diambil dari penjual" tetap bisa ditekan;
  - `courierUpdateLocation` gagal `network` → tidak ada pesan error di layar, panggilan berikutnya tetap dikirim;
  - unmount → subscription `remove()` dipanggil.
- [ ] **Step 2: Run** `pnpm --filter @lokta/mobile test` — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** `pnpm --filter @lokta/mobile test` dan typecheck — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): share the courier's position while carrying parcels`

---

### Task 4: Lacak paket dan suhu di detail order

**Files:**
- Create: `apps/mobile/src/features/tracking/{TrackingCard.tsx,TrackingMap.tsx,TrackingMap.web.tsx}`
- Modify: `apps/mobile/src/api/{types,supabaseApi,fakeApi}.ts`, `apps/mobile/src/app/(app)/order/[id].tsx`, `apps/mobile/src/lib/realtime.ts`, `apps/mobile/src/i18n/{id,en}.ts`
- Test: `apps/mobile/__tests__/tracking.test.tsx`

**Interfaces:**
- Consumes: `OrderTracking`, `routePoints`, `etaMinutes` (Task 1).
- Produces:
  - `LoktaApi.orderTracking(orderId: string): Promise<OrderTracking>`; fake: dibangun dari order fake + `courierPositions: Map<orderId, {lat,lng,updated_at}>`.
  - Query `['tracking', orderId]`, `refetchInterval` 15 detik hanya saat status `in_transit`; realtime `onOrderChange` meng-invalidate `['tracking', orderId]`.
  - `TrackingCard({ tracking })`: judul **Lacak paket**; peta; baris "Kurir ±N menit lagi ke <stasiun>" bila ada kurir, atau "Posisi kurir belum tersedia" saat `in_transit` tanpa kurir; daftar titik perjalanan (label + jam).
  - `TrackingMap` native: `MapView` + `Polyline` semua `routePoints` + `Marker` per titik (kurir ikon motor, stasiun ikon loker). Web: `react-native-svg` (sudah terpasang) 300×180 yang memproyeksikan titik ke kotak (min/max lat-lng) dengan garis dan titik berlabel, `accessibilityLabel` "Peta rute paket".
  - Detail order: kartu tracking tampil untuk `awaiting_dropoff|in_transit`; untuk `ready_for_pickup|overdue` tampil "Suhu loker #N: 30,5 °C" (TRK-6) bila `compartment.temperature_c` ada.
- [ ] **Step 1: Write the failing tests** (`tracking.test.tsx`, FakeLoktaApi):
  - order `in_transit` dengan 2 titik + posisi kurir ~5,2 km dari stasiun → "Lacak paket", "Kurir ±13 menit lagi ke MRT Fatmawati", kedua label titik tampil, peta berlabel "Peta rute paket";
  - tanpa posisi kurir → "Posisi kurir belum tersedia", tanpa teks menit;
  - order `ready_for_pickup` → tidak ada "Lacak paket", tampil "Suhu loker #1: 30,5 °C";
  - `emitOrderChange` → `orderTracking` dipanggil lagi;
  - kegagalan `orderTracking` (`network`) → detail order tetap tampil, kartu tracking menampilkan pesan error tanpa merusak layar.
- [ ] **Step 2: Run** `pnpm --filter @lokta/mobile test` — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** `pnpm --filter @lokta/mobile test`, typecheck, `export:check` — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(mobile): show live tracking and locker temperature on the order`

---

### Task 5: Toko contoh di web (`/shop`)

**Files:**
- Create: `apps/web/src/shop/{ShopApp.tsx,catalog.ts,types.ts,shopApi.ts,fakeShopApi.ts}`, `apps/web/src/shop/pages/{CatalogPage,CheckoutPage,OrderPage}.tsx`
- Modify: `apps/web/src/main.tsx`, `apps/web/src/copy.ts`
- Test: `apps/web/src/shop/Shop.test.tsx`, `apps/web/src/shop/shop.integration.test.ts`

**Interfaces:**
- Consumes: `ecommerce_checkout`, `ecommerce_advance`, `station_availability(p_size)`, `rankStations`, `sizeForItemCount`.
- Produces:
  - `catalog.ts`: `SHOP_NAME = 'Toko Contoh LOKTA'`, `PRODUCTS: { id; name; price }[]` — 4 produk generik (mis. "Botol Minum 600 ml" Rp45.000, "Kaus Polos" Rp79.000, "Buku Catatan A5" Rp25.000, "Earphone Kabel" Rp60.000).
  - `interface ShopApi { signIn(email, password): Promise<void>; signOut(): Promise<void>; currentRole(): Promise<UserRole | null>; stations(size): Promise<ShopStation[]>; checkout(input: { stationId; size; items: CartItem[]; packageRef: string }): Promise<{ orderId: string; code: string; compartmentNumber: number | null }>; advance(orderId): Promise<{ label: string; status: OrderStatus }>; journey(orderId): Promise<{ label: string; at: string }[]> }` + `createSupabaseShopApi(client)` + `FakeShopApi`. Error = `ShopApiError(code)`.
  - `type ShopStation = StationStats & { name: string }` (`StationStats` dari `@lokta/shared`, kolom hasil `station_availability`), `type CartItem = { productId: string; name: string; price: number; qty: number }`.
  - `ShopApp({ api })`: Katalog (tambah ke keranjang, jumlah) → Checkout (ringkasan, opsi pengiriman **LOKTA Station Pickup** satu-satunya, pilih stasiun: daftar dari `stations(size)` diurutkan `rankStations` dari lokasi demo `-6.2615, 106.8106`, yang teratas berlabel "Rekomendasi AI"; login email/password akun LOKTA — role selain `customer` → "Gunakan akun customer LOKTA"; **Bayar & pesan**) → Halaman pesanan (kode `LKT…`, stasiun, "Buka app LOKTA untuk melacak", tombol **Simulasikan perjalanan paket**, daftar titik perjalanan).
  - `main.tsx`: `location.pathname.startsWith('/shop')` → `<ShopApp api={createSupabaseShopApi(client)} />`, selain itu `<App />`.
- [ ] **Step 1: Write the failing tests**
  - `Shop.test.tsx` (FakeShopApi):
    - katalog menampilkan 4 produk dan "Toko Contoh LOKTA"; tambah 2 barang → checkout menyebut ukuran "Sedang (M)";
    - daftar stasiun: yang skornya tertinggi berlabel "Rekomendasi AI"; stasiun offline tidak bisa dipilih;
    - login akun kurir → "Gunakan akun customer LOKTA", tidak ada `checkout`;
    - **Bayar & pesan** → `checkout({stationId, size:'M', items, packageRef})` lalu halaman pesanan dengan kode;
    - `no_compartment_available` → "Loker ukuran ini penuh di stasiun itu, pilih stasiun lain", keranjang tetap;
    - **Simulasikan perjalanan paket** 3× → 3 titik baru tampil; ke-4 → "Paket sudah menuju stasiun — tunggu kurir"; tombol nonaktif selama permintaan berjalan (dua klik cepat → satu `advance`).
  - `shop.integration.test.ts` (Supabase lokal): customer seed checkout 1 barang ke MRT Fatmawati → order `ecommerce` `awaiting_dropoff`; 3× advance → status `in_transit`; ke-4 → `journey_complete`.
- [ ] **Step 2: Run** `pnpm --filter @lokta/web test` dan `test:integration` — Expected: FAIL.
- [ ] **Step 3: Implement**.
- [ ] **Step 4: Run** perintah yang sama + typecheck — Expected: PASS.
- [ ] **Step 5: Commit** — `feat(web): add a sample shop with LOKTA station pickup`

---

### Task 6: Dokumentasi dan verifikasi browser

**Files:**
- Modify: `apps/web/README.md` (bagian "Toko contoh"), `apps/mobile/README.md` (Lacak paket + lokasi kurir), `supabase/README.md`, `docs/superpowers/plans/2026-11-26-lokta-roadmap.md` (baris 5a/5b)

**Interfaces:** —

- [ ] **Step 1: Jalankan semua** — `pnpm test`, typecheck web + mobile, `export:check`, `pnpm db:reset && pnpm db:test`, integration mobile lalu web · Expected: hijau.
- [ ] **Step 2: Verifikasi di browser** (`/shop`, app web customer, app web kurir, simulator `device-1`):
  1. `/shop` → 2 barang → MRT Fatmawati (Rekomendasi AI bila teratas) → login `customer@lokta.test` → Bayar & pesan → kode order;
  2. app customer: order baru muncul di Pesanan (Dalam perjalanan / Menunggu) dengan produk dari toko;
  3. Simulasikan perjalanan 3× → detail order app menampilkan titik baru tanpa refresh (realtime) dan peta rute web;
  4. posisi kurir: kurir seed mengirim posisi (app kurir dengan izin lokasi, atau RPC `courier_update_location` dari skrip lokal bila izin peramban tidak tersedia) → detail order menampilkan "Kurir ±N menit lagi";
  5. kurir menaruh paket lewat sesi stasiun + simulator → detail order: "Suhu loker #N".
- [ ] **Step 3: Commit** — `docs: describe live tracking and the sample shop`

---

## Definition of Done (Plan 5a)

- `pnpm test`, `pnpm db:test`, typecheck web + mobile, export mobile, integration mobile/web hijau.
- Demo browser Task 6 Step 2 berjalan seluruhnya.
- 6 commit conventional (satu per task). Plan 5b (sensor simulator SIM-7..9 + anomali dari perangkat, sisa ADM-7: utilisasi per jam, prediksi okupansi, CO₂; peta admin; minor dari 4b; skrip demo akhir) ditulis setelah 5a selesai.
