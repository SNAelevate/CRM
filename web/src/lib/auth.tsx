import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from './api';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'manager' | 'agent' | 'client';
  title?: string | null;
  initials?: string | null;
  account_id?: string | null;
  territory?: string | null;
}

interface AuthState {
  user: User | null;
  account: { id: string; name: string; country: string; region: string; tier: string } | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<AuthState['account']>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ user: User; account: AuthState['account'] }>('/auth/me');
      setUser(data.user);
      setAccount(data.account);
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401) console.error(err);
      setUser(null);
      setAccount(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void load(), [load]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      account,
      loading,
      signIn: async (email, password) => {
        await api.post('/auth/login', { email, password });
        await load();
      },
      signOut: async () => {
        await api.post('/auth/logout');
        setUser(null);
        setAccount(null);
      },
    }),
    [user, account, loading, load],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
