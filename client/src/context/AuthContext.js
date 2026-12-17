import { createContext } from 'react';

/**
 * Holds `{ status, user, login, register, logout }`.
 * status: 'loading' (checking the cookie on first load) | 'authenticated' | 'anonymous'.
 */
export const AuthContext = createContext(null);
