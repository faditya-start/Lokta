import { useState, type FormEvent } from 'react';
import { copy } from '../copy';

type Props = {
  onSubmit?: (email: string, password: string) => void;
  busy?: boolean;
  error?: string | null;
};

export function LoginScreen({ onSubmit, busy = false, error = null }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit?.(email.trim(), password);
  }

  return (
    <main className="min-h-screen bg-card flex items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-lg space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-navy/70">{copy.appTitle}</p>
          <h1 className="text-xl font-bold text-navy">{copy.login.title}</h1>
        </div>
        <label className="block text-sm font-medium text-slate-700">
          {copy.login.email}
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-navy focus:outline-none"
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          {copy.login.password}
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-navy focus:outline-none"
          />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-full bg-navy py-2.5 font-semibold text-white disabled:opacity-60"
        >
          {copy.login.submit}
        </button>
      </form>
    </main>
  );
}
