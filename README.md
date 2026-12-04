# LOKTA

LOKTA adalah prototipe *smart parcel locker*: paket diterima, disimpan, dan diambil secara mandiri dengan kode QR. Repositori ini berisi aplikasi mobile, simulator loker berbasis web, dan backend Supabase, sehingga seluruh alur bisa didemokan tanpa perangkat keras.

Detail produk ada di [`prd.md`](prd.md).

## Isi monorepo

| Path | Isi |
|---|---|
| `apps/mobile` | Aplikasi Expo (React Native) untuk tiga peran: customer, kurir, admin. Lihat [README-nya](apps/mobile/README.md) |
| `apps/web` | Simulator loker dan dashboard admin. Lihat [README-nya](apps/web/README.md) |
| `packages/shared` | Tipe dan kode yang dipakai bersama |
| `supabase` | Konfigurasi, migrasi, seed, dan tes database. Lihat [README-nya](supabase/README.md) |
| `docs` | Dokumen pendukung, termasuk panduan demo |

## Teknologi

- pnpm workspace, TypeScript
- Expo dan Expo Router (mobile)
- Vite (web)
- Supabase: Auth, Postgres, Realtime, Edge Functions
- Vitest dan Jest untuk pengujian

## Menjalankan

Prasyarat: Node.js, pnpm 10, dan Docker (untuk Supabase lokal).

```bash
pnpm install
pnpm db:start          # menyalakan Supabase lokal
```

Salin `apps/mobile/.env.example` ke `apps/mobile/.env.local` dan isi `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` dari output `db:start`. Lakukan hal serupa untuk `apps/web/.env.example`.

```bash
pnpm dev:web           # simulator loker dan dashboard web
pnpm dev:mobile        # aplikasi mobile (Expo Go)
pnpm dev:mobile:web    # aplikasi mobile di browser
```

## Skrip

| Perintah | Fungsi |
|---|---|
| `pnpm test` | Jalankan semua tes di workspace |
| `pnpm db:start` / `pnpm db:stop` | Nyalakan / matikan Supabase lokal |
| `pnpm db:reset` | Reset database dan terapkan migrasi serta seed |
| `pnpm db:test` | Jalankan tes database |
| `pnpm db:types` | Hasilkan tipe TypeScript dari skema |
