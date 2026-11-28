type Env = { VITE_SUPABASE_URL?: string; VITE_SUPABASE_PUBLISHABLE_KEY?: string };

/** Both values are needed to reach Supabase; without them every screen would crash on start. */
export const isConfigured = (env: Env) => Boolean(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY);

/** Shown instead of a blank page when apps/web/.env.local is missing the Supabase key. */
export function ConfigMissing() {
  return (
    <main className="min-h-screen bg-card flex items-center justify-center px-4">
      <div className="max-w-lg space-y-3 rounded-2xl bg-white p-6 shadow-lg">
        <h1 className="text-lg font-bold text-navy">Konfigurasi web belum lengkap</h1>
        <p className="text-slate-700">
          Isi <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_PUBLISHABLE_KEY</code> (dan{' '}
          <code className="rounded bg-slate-100 px-1">VITE_SUPABASE_URL</code>) di{' '}
          <code className="rounded bg-slate-100 px-1">apps/web/.env.local</code>, lalu muat ulang halaman.
        </p>
        <p className="text-sm text-slate-600">
          Nilainya tampil di output <code className="rounded bg-slate-100 px-1">pnpm db:start</code> (atau{' '}
          <code className="rounded bg-slate-100 px-1">pnpm exec supabase status</code>), sama dengan{' '}
          <code className="rounded bg-slate-100 px-1">EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> di{' '}
          <code className="rounded bg-slate-100 px-1">apps/mobile/.env.local</code>.
        </p>
      </div>
    </main>
  );
}
