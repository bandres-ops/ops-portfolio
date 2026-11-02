import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import api, { beginLogout, completeLogin, refreshAuthSession } from '../services/api';
import { clearAccessToken, setAccessToken } from '../services/authTokenStore';
import { clearNativeRefreshToken, getNativeOfflineIdentity, setNativeOfflineIdentity, setNativeRefreshToken } from '../services/nativeAuthSession';
import { revokePushDevice, clearPushUser } from '../services/pushNotifications';
import { isolateOfflineScannerOwner } from '../services/offlineScannerStore';

const AuthContext = createContext(null);

const persistNativeSession = async (refreshToken, user) => {
  try {
    await setNativeRefreshToken(refreshToken);
    await setNativeOfflineIdentity(user);
  } catch (error) {
    await clearNativeRefreshToken().catch(() => {});
    throw error;
  }
};

const clearBrowserSessionState = () => {
  // Capacitor Preferences uses localStorage on the web. Preserve only
  // owner-scoped pending GPS operations; the next account uses a different
  // key and cannot read or sync them through the application.
  const pendingLocationQueues = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.includes('identifikte:location:v1:')) pendingLocationQueues.push([key, localStorage.getItem(key)]);
  }
  localStorage.clear();
  pendingLocationQueues.forEach(([key, value]) => localStorage.setItem(key, value));
  sessionStorage.clear();
};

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

        if (session.accessToken && session.user) {
          setUser(session.user);
        } else {
          clearAccessToken();
          setUser(null);
        }

        if (session.accessToken) {
          setAccessToken(session.accessToken);
        }
      } catch (error) {
        if (cancelled) return;
        clearAccessToken();
        const offlineIdentity = !error?.authFailure && !error?.response
          ? await getNativeOfflineIdentity().catch(() => null)
          : null;
        setUser(offlineIdentity ? { ...offlineIdentity, offlineSession: true } : null);
      } finally {
        setLoading(false);
      }
    };

    hydrateSession();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleInvalidSession = () => {
      if (user?.organizationId && user?.id) void isolateOfflineScannerOwner({ organizationId: user.organizationId, userId: user.id }).catch(() => {});
      clearAccessToken();
      setUser(null);
      setLoading(false);
    };
    window.addEventListener('identifikte:auth-invalid', handleInvalidSession);
    return () => window.removeEventListener('identifikte:auth-invalid', handleInvalidSession);
  }, [user?.organizationId, user?.id]);

  const reloadUser = useCallback(async () => {
    if (logoutInProgressRef.current) return null;
    try {
      const session = await refreshAuthSession({ allowLegacy: false });
      if (logoutInProgressRef.current) return null;
      if (!session.accessToken || !session.user) {
        clearAccessToken();
        setUser(null);
        return null;
      }
      if (session.user) {
        setUser(session.user);
      }
      if (session.accessToken) {
        setAccessToken(session.accessToken);
      }
      return session.user;
    } catch {
      console.error('Failed to reload user.');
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
    // Native refresh tokens are persisted only in platform secure storage;
    // web refresh remains managed by the backend through its HttpOnly cookie.
    const accessToken = data.data.accessToken || data.data.tokens?.accessToken;
    if (!accessToken) throw new Error('Login did not establish an authenticated session.');

    await persistNativeSession(data.data.tokens?.refreshToken, nextUser);
    completeLogin();
    logoutInProgressRef.current = false;
    logoutPromiseRef.current = null;
    if (accessToken) {
      setAccessToken(accessToken);
    }

    setUser(nextUser);
    return nextUser;
  }, []);

  const verifyMfa = useCallback(async (challengeToken, code, isRecovery = false) => {
    const endpoint = isRecovery ? '/api/auth/mfa/verify-recovery' : '/api/auth/mfa/verify-login';
    const payload = isRecovery ? { challengeToken, recoveryCode: code } : { challengeToken, code };
    
    const { data } = await api.post(endpoint, payload);
    const nextUser = data.data.user;
    const accessToken = data.data.accessToken || data.data.tokens?.accessToken;
    if (!accessToken) throw new Error('MFA verification did not establish an authenticated session.');

    await persistNativeSession(data.data.tokens?.refreshToken, nextUser);
    completeLogin();
    logoutInProgressRef.current = false;
    logoutPromiseRef.current = null;
    if (accessToken) {
      setAccessToken(accessToken);
    }

    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(async (broadcast = true) => {
    if (logoutPromiseRef.current) return logoutPromiseRef.current;

    logoutInProgressRef.current = true;
    if (user?.organizationId && user?.id) {
      await isolateOfflineScannerOwner({ organizationId: user.organizationId, userId: user.id }).catch(() => {});
    }
    await revokePushDevice().catch(() => {});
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
      } catch {
        // The local session is still cleared, but callers can distinguish a
        // server-side failure instead of treating it as a successful revoke.
        console.error('Logout request failed');
      } finally {
        clearAccessToken();
        await clearNativeRefreshToken().catch(() => {});
        clearPushUser();
        setUser(null);
        clearBrowserSessionState();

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
  }, [user?.organizationId, user?.id]);

  useEffect(() => {
    let channel;
    try {
      channel = new BroadcastChannel('identifikte_session');
      channel.onmessage = (event) => {
        if (event.data.type === 'LOGOUT') {
          if (user?.organizationId && user?.id) {
            void isolateOfflineScannerOwner({ organizationId: user.organizationId, userId: user.id }).catch(() => {});
          }
          logoutInProgressRef.current = true;
          beginLogout();
          clearAccessToken();
          setUser(null);
          clearNativeRefreshToken().catch(() => {});
          clearBrowserSessionState();
          window.location.href = '/login';
        }
      };
    } catch {
      // Ignore
    }
    return () => channel?.close();
  }, [user?.organizationId, user?.id]);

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
