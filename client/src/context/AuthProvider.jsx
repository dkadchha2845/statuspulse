import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { AuthContext } from './AuthContext.js';
import * as authApi from '../api/auth.js';
import { setUnauthorizedHandler } from '../api/client.js';

const ANONYMOUS = { status: 'anonymous', user: null };

export default function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ status: 'loading', user: null });

  // On first load, ask the API who we are. The httpOnly cookie is sent
  // automatically; JavaScript cannot read it, so this is the only way to know.
  useEffect(() => {
    const controller = new AbortController();
    authApi
      .getCurrentUser({ signal: controller.signal })
      .then((user) => setAuth({ status: 'authenticated', user }))
      .catch(() => {
        if (!controller.signal.aborted) setAuth(ANONYMOUS);
      });
    return () => controller.abort();
  }, []);

  // If any later request gets a 401, the session expired: log out locally.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAuth(ANONYMOUS);
      toast.error('Your session has expired. Please log in again.', { id: 'session-expired' });
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = useCallback(async (credentials) => {
    const user = await authApi.login(credentials);
    setAuth({ status: 'authenticated', user });
    return user;
  }, []);

  const register = useCallback(async (details) => {
    const user = await authApi.register(details);
    setAuth({ status: 'authenticated', user });
    return user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setAuth(ANONYMOUS);
    }
  }, []);

  const value = useMemo(
    () => ({ ...auth, login, register, logout }),
    [auth, login, register, logout],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}
