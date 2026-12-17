import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, clearStoredAuth, getStoredToken, getStoredUser, storeAuth } from '../lib/api';
import type { Role, User } from '../lib/types';

interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

interface RegisterPayload {
  full_name: string;
  organization_name: string;
  email: string;
  password: string;
  role: Exclude<Role, 'admin'>;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  checking: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<User | null>(() => (getStoredToken() ? getStoredUser<User>() : null));
  const [checking, setChecking] = useState<boolean>(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    clearStoredAuth();
    setUser(null);
    setToken(null);
    setChecking(false);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('shelflife:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('shelflife:unauthorized', handleUnauthorized);
  }, [logout]);

  useEffect(() => {
    if (!getStoredToken()) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await api.get<{ user: User }>('/auth/me');
        if (cancelled) return;
        setUser(data.user);
        storeAuth(getStoredToken()!, data.user);
      } catch {
        if (!cancelled) logout();
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [logout]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api.post<AuthResponse>('/auth/login', { email, password }, { auth: false });
    storeAuth(data.access_token, data.user);
    setToken(data.access_token);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const data = await api.post<AuthResponse>('/auth/register', payload, { auth: false });
    storeAuth(data.access_token, data.user);
    setToken(data.access_token);
    setUser(data.user);
    return data.user;
  }, []);

  const value = useMemo(
    () => ({ user, token, checking, login, register, logout }),
    [user, token, checking, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
