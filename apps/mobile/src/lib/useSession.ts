import { useEffect, useState } from 'react';
import { getApi } from './apiInstance';

export type Session = { status: 'loading' | 'signed_out' | 'signed_in'; userId: string | null };

export function useSession(): Session {
  const [session, setSession] = useState<Session>({ status: 'loading', userId: null });

  useEffect(() => {
    const api = getApi();
    let alive = true;
    const apply = (userId: string | null) => {
      if (alive) setSession({ status: userId ? 'signed_in' : 'signed_out', userId });
    };
    api.currentUserId().then(apply).catch(() => apply(null));
    const off = api.onAuthChange(apply);
    return () => {
      alive = false;
      off();
    };
  }, []);

  return session;
}
