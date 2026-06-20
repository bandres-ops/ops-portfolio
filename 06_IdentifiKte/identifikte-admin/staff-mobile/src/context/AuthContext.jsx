import { createContext, useContext, useEffect, useState } from 'react';
import api, { refreshAuthSession } from '../services/api';
import { clearAccessToken, setAccessToken } from '../services/authTokenStore';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const hydrateSession = async () => {
      const stored = localStorage.getItem('user');
      if (stored) {
        try {
          setUser(JSON.parse(stored));
        } catch {
          localStorage.removeItem('user');
        }
      }

      try {
        const session = await refreshAuthSession({ allowLegacy: true });
        if (cancelled) return;

        if (session.user) {
          setUser(session.user);
          localStorage.setItem('user', JSON.stringify(session.user));
        }

        if (session.accessToken) {
          setAccessToken(session.accessToken);
        }
      } catch {
        if (!cancelled) {
          clearAccessToken();
          localStorage.removeItem('user');
          localStorage.removeItem('accessToken');
          localStorage.removeItem('refreshToken');
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    hydrateSession();

    return () => {
      cancelled = true;
    };
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/api/auth/login', { email, password });
    const { user: nextUser } = data.data;
    const accessToken = data.data.accessToken || data.data.tokens?.accessToken;

    if (accessToken) {
      setAccessToken(accessToken);
    }

    localStorage.setItem('user', JSON.stringify(nextUser));
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    setUser(nextUser);

    return nextUser;
  };

  const logout = async () => {
    try {
      await api.post('/api/auth/logout', {});
    } catch {
      // Ignore logout network failures.
    }

    clearAccessToken();
    localStorage.removeItem('user');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
