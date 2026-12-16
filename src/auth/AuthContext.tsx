import { createContext, useContext, useState, type ReactNode } from 'react';

export interface Session {
  user: string;
  token: string;
}
interface AuthCtx {
  session: Session | null;
  login: (user: string, password: string) => Promise<void>;
  logout: () => void;
}

const KEY = 'app:session';
const Ctx = createContext<AuthCtx | null>(null);

/** Replace this with your real endpoint. It must return { token: string }. */
const DEFAULT_USER: string = import.meta.env.VITE_DEFAULT_USER ?? 'admin';
const DEFAULT_PASSWORD: string = import.meta.env.VITE_DEFAULT_PASSWORD ?? 'admin';
const LOGIN_URL: string | undefined = import.meta.env.VITE_LOGIN_URL; // optional backend endpoint

async function authenticate(user: string, password: string): Promise<Session> {
  // Default user
  if (user === DEFAULT_USER && password === DEFAULT_PASSWORD) {
    return { user, token: 'default-user' };
  }
  // No backend configured: only the default user can sign in
  if (!LOGIN_URL) throw new Error('Usuario o contraseña incorrectos.');

  const res = await fetch(LOGIN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user, password }),
  });
  if (!res.ok) {
    throw new Error(
      res.status === 401 ? 'Usuario o contraseña incorrectos.' : 'No se pudo iniciar sesión. Intenta de nuevo.',
    );
  }
  const data = (await res.json()) as { token: string };
  return { user, token: data.token };
}

function restore(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(restore);

  const login: AuthCtx['login'] = async (user, password) => {
    const s = await authenticate(user, password);
    sessionStorage.setItem(KEY, JSON.stringify(s));
    setSession(s);
  };
  const logout = () => {
    sessionStorage.removeItem(KEY);
    setSession(null);
  };

  return <Ctx.Provider value={{ session, login, logout }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth requiere <AuthProvider>');
  return c;
}