import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api.get('/auth/me').then((r) => alive && setUser(r.user)).catch(() => {}).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  // Any API call that comes back 401 (expired/deactivated session) signs the user out locally.
  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('helpmate:unauthorized', onUnauthorized);
    return () => window.removeEventListener('helpmate:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (email, password) => { const r = await api.post('/auth/login', { email, password }); setUser(r.user); return r.user; }, []);
  const verifyOtp = useCallback(async (email, code) => { const r = await api.post('/auth/verify-otp', { email, code }); setUser(r.user); return r.user; }, []);
  const logout = useCallback(async () => { try { await api.post('/auth/logout'); } finally { setUser(null); } }, []);

  const value = useMemo(() => ({ user, setUser, loading, login, verifyOtp, logout }), [user, loading, login, verifyOtp, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
