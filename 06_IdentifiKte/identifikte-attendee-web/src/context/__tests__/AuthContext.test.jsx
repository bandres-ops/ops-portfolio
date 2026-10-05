import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthProvider, useAuth } from '../AuthContext';
import { AUTH_STATUS } from '../authStatus';
import * as authService from '../../services/authService';
import * as api from '../../services/api';
import { clearAccessToken, getAccessToken, setAccessToken } from '../../services/authTokenStore';
import { clearOfflineWallet } from '../../services/offlineWalletStore';

vi.mock('../../services/authService', () => ({ getProfile: vi.fn(), login: vi.fn(), logout: vi.fn() }));
vi.mock('../../services/api', () => ({ refreshAuthSession: vi.fn(), clearLegacyAuthStorage: vi.fn() }));
vi.mock('../../services/authTokenStore', () => ({ clearAccessToken: vi.fn(), getAccessToken: vi.fn(), setAccessToken: vi.fn() }));
vi.mock('../../services/offlineWalletStore', () => ({
  clearOfflineWallet: vi.fn(),
  clearOfflineWalletForOtherUser: vi.fn().mockResolvedValue(),
}));

describe('AuthContext confirmed-session boundary', () => {
  const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>;

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.clearAllMocks();
    clearOfflineWallet.mockResolvedValue();
    authService.logout.mockResolvedValue();
  });

  it('never authenticates from legacy profile cache and removes it on bootstrap', async () => {
    localStorage.setItem('attendee_profile_cache', JSON.stringify({ id: 'legacy-user', email: 'private@example.test' }));
    api.refreshAuthSession.mockRejectedValue(new Error('Network Error'));
    const { result } = renderHook(() => useAuth(), { wrapper });
    expect(result.current.status).toBe(AUTH_STATUS.INITIALIZING);
    expect(result.current.user).toBeNull();
    await waitFor(() => expect(result.current.status).toBe(AUTH_STATUS.NETWORK_ERROR));
    expect(result.current.user).toBeNull();
    expect(localStorage.getItem('attendee_profile_cache')).toBeNull();
    expect(authService.getProfile).not.toHaveBeenCalled();
  });

  it('confirms refresh then fetches the profile before becoming authenticated', async () => {
    const profile = { id: 'user-b', fullName: 'Server Profile', settings: { language: 'es' } };
    api.refreshAuthSession.mockResolvedValue({ accessToken: 'ephemeral-token' });
    authService.getProfile.mockResolvedValue(profile);
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe(AUTH_STATUS.AUTHENTICATED));
    expect(result.current.user).toEqual(profile);
    expect(localStorage.getItem('attendee_profile_cache')).toBeNull();
  });

  it('ends unauthenticated for absent or tokenless session', async () => {
    api.refreshAuthSession.mockResolvedValue({});
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe(AUTH_STATUS.UNAUTHENTICATED));
    expect(result.current.user).toBeNull();
    expect(authService.getProfile).not.toHaveBeenCalled();
  });

  it('does not accept a refresh response without an access token', async () => {
    localStorage.setItem('attendee_profile_cache', JSON.stringify({ id: 'user-a' }));
    api.refreshAuthSession.mockResolvedValue({ accessToken: null, user: { id: 'user-a' } });
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe(AUTH_STATUS.UNAUTHENTICATED));
    expect(result.current.user).toBeNull();
    expect(authService.getProfile).not.toHaveBeenCalled();
  });

  it('supports normal login from the server without writing profile storage', async () => {
    const profile = { id: 'user-b', fullName: 'User B' };
    authService.login.mockResolvedValue({ id: 'user-b' });
    getAccessToken.mockReturnValue('memory-token');
    authService.getProfile.mockResolvedValue(profile);
    api.refreshAuthSession.mockResolvedValue({});
    localStorage.setItem('attendee_profile_cache', JSON.stringify({ id: 'user-a' }));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe(AUTH_STATUS.UNAUTHENTICATED));
    await act(async () => result.current.login('b@example.test', 'password'));
    expect(result.current.user).toEqual(profile);
    expect(result.current.status).toBe(AUTH_STATUS.AUTHENTICATED);
    expect(localStorage.getItem('attendee_profile_cache')).toBeNull();
    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(localStorage.getItem('refreshToken')).toBeNull();
    expect(clearOfflineWallet).toHaveBeenCalled();
  });

  it('clears legacy cache and offline wallet on logout without failing if legacy removal throws', async () => {
    api.refreshAuthSession.mockResolvedValue({ accessToken: 'session-token' });
    authService.getProfile.mockResolvedValue({ id: 'user-a' });
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe(AUTH_STATUS.AUTHENTICATED));
    clearOfflineWallet.mockRejectedValue(new Error('IndexedDB unavailable'));
    const remove = Storage.prototype.removeItem;
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function removeItem(key) {
      if (key === 'attendee_profile_cache') throw new Error('blocked');
      return remove.call(this, key);
    });
    await act(async () => result.current.logout());
    expect(result.current.user).toBeNull();
    expect(result.current.status).toBe(AUTH_STATUS.UNAUTHENTICATED);
    expect(clearAccessToken).toHaveBeenCalled();
    expect(clearOfflineWallet).toHaveBeenCalled();
  });

  it('uses the explicit magic-login session operation and never stores the profile', async () => {
    api.refreshAuthSession.mockResolvedValue({});
    authService.getProfile.mockResolvedValue({ id: 'magic-user' });
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe(AUTH_STATUS.UNAUTHENTICATED));
    await act(async () => result.current.completeMagicLogin('magic-access-token'));
    expect(setAccessToken).toHaveBeenCalledWith('magic-access-token');
    expect(authService.getProfile).toHaveBeenCalled();
    expect(result.current.status).toBe(AUTH_STATUS.AUTHENTICATED);
    expect(localStorage.getItem('attendee_profile_cache')).toBeNull();
  });

  it('does not block successful login if IndexedDB cleanup fails', async () => {
    authService.login.mockResolvedValue({ id: 'user-b' });
    getAccessToken.mockReturnValue('memory-token');
    authService.getProfile.mockResolvedValue({ id: 'user-b' });
    api.refreshAuthSession.mockResolvedValue({});
    clearOfflineWallet.mockRejectedValue(new Error('IndexedDB unavailable'));
    const { result } = renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.status).toBe(AUTH_STATUS.UNAUTHENTICATED));
    await act(async () => result.current.login('b@example.test', 'password'));
    expect(result.current.status).toBe(AUTH_STATUS.AUTHENTICATED);
  });
});
