import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api, { beginLogout, refreshAuthSession } from '../services/api';
import { clearAccessToken, setAccessToken } from '../services/authTokenStore';
import { clearNativeRefreshToken, setNativeRefreshToken } from '../services/nativeAuthSession';
import { revokePushDevice, clearPushUser } from '../services/pushNotifications';
import { clearLocationQueuesForUser } from '../utils/locationQueue';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const logoutPromiseRef = useRef(null);
  const logoutInProgressRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const hydrateSession = async () => {
      try {
        const session = await refreshAuthSession({ allowLegacy: false });
        if (cancelled || logoutInProgressRef.current) return;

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
        setLoading(false);
      }
    };

    hydrateSession();

    return () => {
      cancelled = true;
    };
  }, []);

  const reloadUser = useCallback(async () => {
    if (logoutInProgressRef.current) return null;
    try {
      const session = await refreshAuthSession({ allowLegacy: false });
      if (logoutInProgressRef.current) return null;
      if (session.user) {
        setUser(session.user);
      }
      if (session.accessToken) {
        setAccessToken(session.accessToken);
      }
      return session.user;
    } catch (err) {
      console.error('Failed to reload user', err);
      return null;
    }
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/api/auth/login', { email, password });
    
    if (data.data.mfaRequired) {
      return data.data; // { mfaRequired, challengeToken }
    }
    
    const nextUser = data.data.user;
    // Access token stored in-memory only (authTokenStore).
    // Refresh token is managed exclusively by the backend via HttpOnly cookie.
    const accessToken = data.data.accessToken || data.data.tokens?.accessToken;

    if (accessToken) {
      setAccessToken(accessToken);
    }
    await setNativeRefreshToken(data.data.tokens?.refreshToken);

    setUser(nextUser);
    return nextUser;
  }, []);

  const verifyMfa = useCallback(async (challengeToken, code, isRecovery = false) => {
    const endpoint = isRecovery ? '/api/auth/mfa/verify-recovery' : '/api/auth/mfa/verify-login';
    const payload = isRecovery ? { challengeToken, recoveryCode: code } : { challengeToken, code };
    
    const { data } = await api.post(endpoint, payload);
    const nextUser = data.data.user;
    const accessToken = data.data.accessToken || data.data.tokens?.accessToken;

    if (accessToken) {
      setAccessToken(accessToken);
    }
    await setNativeRefreshToken(data.data.tokens?.refreshToken);

    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(async (broadcast = true) => {
    if (logoutPromiseRef.current) return logoutPromiseRef.current;

    logoutInProgressRef.current = true;
    await clearLocationQueuesForUser({ organizationId: user?.organizationId, userId: user?.id }).catch(() => {});
    await revokePushDevice();
    beginLogout();
    setUser(null);
    logoutPromiseRef.current = (async () => {
      let serverInvalidated = false;
      try {
        // Keep the current access token available for the revoke request. The
        // API can then invalidate the durable refresh session by bearer token
        // as well as by cookie, which is important when the browser does not
        // send a legacy/mismatched refresh cookie.
        await api.post('/api/auth/logout', {});
        serverInvalidated = true;
      } catch (error) {
        // The local session is still cleared, but callers can distinguish a
        // server-side failure instead of treating it as a successful revoke.
        console.error('Logout request failed', error);
      } finally {
        clearAccessToken();
        await clearNativeRefreshToken();
        clearPushUser();
        setUser(null);
        localStorage.clear();
        sessionStorage.clear();

        if (broadcast) {
          try {
            const channel = new BroadcastChannel('identifikte_session');
            channel.postMessage({ type: 'LOGOUT' });
            channel.close();
          } catch {
            // Ignore BroadcastChannel errors in unsupported environments.
          }
        }

      }

      window.location.replace('/login');
      return { serverInvalidated };
    })();

    return logoutPromiseRef.current;
  }, []);

  useEffect(() => {
    let channel;
    try {
      channel = new BroadcastChannel('identifikte_session');
      channel.onmessage = (event) => {
        if (event.data.type === 'LOGOUT') {
          logoutInProgressRef.current = true;
          beginLogout();
          clearAccessToken();
          setUser(null);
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
    () => ({ user, login, verifyMfa, logout, loading, reloadUser }),
    [user, loading, login, verifyMfa, logout, reloadUser]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
