import { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import api, { refreshAuthSession } from '../services/api';
import { clearAccessToken, setAccessToken } from '../services/authTokenStore';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const hydrateSession = async () => {
      // accessToken is already in-memory (authTokenStore). No need to read from localStorage.
      // We hydrate user state exclusively from the httpOnly-cookie refresh endpoint.
      try {
        const session = await refreshAuthSession({ allowLegacy: false });
        if (cancelled) return;

        if (session.user) {
          setUser(session.user);
        }

        if (session.accessToken) {
          setAccessToken(session.accessToken);
        }
      } catch {
        if (!cancelled) {
          clearAccessToken();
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

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/api/auth/login', { email, password });
    const nextUser = data.data.user;
    const accessToken = data.data.accessToken || data.data.tokens?.accessToken;
    const refreshToken = data.data.tokens?.refreshToken;

    if (accessToken) {
      setAccessToken(accessToken);
    }
    if (refreshToken) {
      localStorage.setItem('identifikte_refresh_token', refreshToken);
    }

    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(async (broadcast = true) => {
    try {
      await api.post('/api/auth/logout', {});
    } catch (error) {
      console.error(error);
    }
    clearAccessToken();
    localStorage.clear();
    sessionStorage.clear();
    
    if (broadcast) {
      try {
        const channel = new BroadcastChannel('identifikte_session');
        channel.postMessage({ type: 'LOGOUT' });
        channel.close();
      } catch (e) {
        // Ignore BroadcastChannel errors in unsupported environments
      }
    }
    
    window.location.href = '/login';
  }, []);

  useEffect(() => {
    let channel;
    try {
      channel = new BroadcastChannel('identifikte_session');
      channel.onmessage = (event) => {
        if (event.data.type === 'LOGOUT') {
          clearAccessToken();
          localStorage.clear();
          sessionStorage.clear();
          window.location.href = '/login';
        }
      };
    } catch (e) {
      // Ignore
    }
    return () => channel?.close();
  }, []);

  const contextValue = useMemo(
    () => ({ user, login, logout, loading }),
    [user, loading, login, logout]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
