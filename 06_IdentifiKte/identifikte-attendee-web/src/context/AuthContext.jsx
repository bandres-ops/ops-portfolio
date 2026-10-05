import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import * as authService from '../services/authService';
import { clearLegacyAuthStorage, refreshAuthSession } from '../services/api';
import { clearAccessToken, getAccessToken, setAccessToken } from '../services/authTokenStore';
import { isConnectivityFailure } from '../services/networkFailure';
import { clearOfflineWallet, clearOfflineWalletForOtherUser } from '../services/offlineWalletStore';
import { AUTH_STATUS } from './authStatus';

const LEGACY_PROFILE_CACHE_KEY = 'attendee_profile_cache';
const AuthContext = createContext({});

const clearLegacyProfileCache = () => {
  try {
    localStorage.removeItem(LEGACY_PROFILE_CACHE_KEY);
  } catch {
    // Browser storage is optional. The legacy value is never read.
  }
};

const clearOfflineWalletBestEffort = async () => {
  try {
    await clearOfflineWallet();
  } catch {
    // Offline wallet persistence must not block normal authentication.
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState(AUTH_STATUS.INITIALIZING);

  useEffect(() => {
    let active = true;
    clearLegacyProfileCache();
    clearLegacyAuthStorage();

    const initializeAuth = async () => {
      try {
        const session = await refreshAuthSession();
        if (!session?.accessToken) {
          clearAccessToken();
          if (active) {
            setUser(null);
            setStatus(AUTH_STATUS.UNAUTHENTICATED);
          }
          return;
        }

        const profile = await authService.getProfile();
        if (!profile?.id) {
          clearAccessToken();
          if (active) {
            setUser(null);
            setStatus(AUTH_STATUS.UNAUTHENTICATED);
          }
          return;
        }

        if (active) {
          clearOfflineWalletForOtherUser(profile.id).catch(() => {});
          setUser(profile);
          setStatus(AUTH_STATUS.AUTHENTICATED);
        }
      } catch (error) {
        clearAccessToken();
        clearLegacyAuthStorage();
        if (active) {
          setUser(null);
          setStatus(isConnectivityFailure(error) ? AUTH_STATUS.NETWORK_ERROR : AUTH_STATUS.UNAUTHENTICATED);
        }
      }
    };

    initializeAuth();
    return () => {
      active = false;
    };
  }, []);

  const establishAuthenticatedSession = useCallback(async (accessToken, { clearOffline = true } = {}) => {
    if (!accessToken || typeof accessToken !== 'string') {
      throw new Error('A valid access token is required.');
    }

    setStatus(AUTH_STATUS.INITIALIZING);
    setUser(null);
    clearLegacyProfileCache();
    clearLegacyAuthStorage();
    setAccessToken(accessToken);

    try {
      if (clearOffline) await clearOfflineWalletBestEffort();
      const profile = await authService.getProfile();
      if (!profile?.id) throw new Error('Authenticated profile is unavailable.');
      setUser(profile);
      setStatus(AUTH_STATUS.AUTHENTICATED);
      return profile;
    } catch (error) {
      clearAccessToken();
      setUser(null);
      setStatus(isConnectivityFailure(error) ? AUTH_STATUS.NETWORK_ERROR : AUTH_STATUS.UNAUTHENTICATED);
      throw error;
    }
  }, []);

  const login = useCallback(async (email, password) => {
    setStatus(AUTH_STATUS.INITIALIZING);
    setUser(null);
    clearLegacyProfileCache();
    clearLegacyAuthStorage();

    try {
      const userData = await authService.login(email, password);
      const accessToken = getAccessToken();
      if (!accessToken || !userData?.id) throw new Error('Login response did not establish a session.');
      await clearOfflineWalletBestEffort();
      const profile = await authService.getProfile();
      if (!profile?.id) throw new Error('Authenticated profile is unavailable.');
      setUser(profile);
      setStatus(AUTH_STATUS.AUTHENTICATED);
      return profile;
    } catch (error) {
      clearAccessToken();
      setUser(null);
      setStatus(isConnectivityFailure(error) ? AUTH_STATUS.NETWORK_ERROR : AUTH_STATUS.UNAUTHENTICATED);
      throw error;
    }
  }, []);

  const completeMagicLogin = useCallback((accessToken) => (
    establishAuthenticatedSession(accessToken)
  ), [establishAuthenticatedSession]);

  const logout = useCallback(async () => {
    setUser(null);
    setStatus(AUTH_STATUS.UNAUTHENTICATED);
    clearLegacyProfileCache();
    try {
      await authService.logout();
    } finally {
      clearAccessToken();
      clearLegacyProfileCache();
      clearLegacyAuthStorage();
      await clearOfflineWalletBestEffort();
    }
  }, []);

  const contextValue = useMemo(() => ({
    user,
    status,
    loading: status === AUTH_STATUS.INITIALIZING,
    login,
    completeMagicLogin,
    logout,
  }), [user, status, login, completeMagicLogin, logout]);

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
