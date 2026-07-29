import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthProvider, useAuth } from '../AuthContext';
import * as authService from '../../services/authService';
import * as api from '../../services/api';

vi.mock('../../services/authService', () => ({
  getProfile: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
}));

vi.mock('../../services/api', () => ({
  refreshAuthSession: vi.fn(),
}));

vi.mock('../../services/authTokenStore', () => ({
  clearAccessToken: vi.fn(),
}));

describe('AuthContext Offline Cache', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  const wrapper = ({ children }) => <AuthProvider>{children}</AuthProvider>;

  it('loads cached user on initial render before API call', async () => {
    const mockCachedUser = { id: 1, name: 'Cached User' };
    localStorage.setItem('attendee_profile_cache', JSON.stringify(mockCachedUser));
    
    // API throws network error to simulate offline
    api.refreshAuthSession.mockRejectedValue(new Error('Network Error'));

    const { result } = renderHook(() => useAuth(), { wrapper });

    // Should immediately have cached user
    expect(result.current.user).toEqual(mockCachedUser);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    // Should STILL have cached user after network error
    expect(result.current.user).toEqual(mockCachedUser);
  });

  it('updates cache when API is successful', async () => {
    const mockApiUser = { id: 1, name: 'API User' };
    
    api.refreshAuthSession.mockResolvedValue({ accessToken: 'test-token' });
    authService.getProfile.mockResolvedValue(mockApiUser);

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.user).toEqual(mockApiUser);
    expect(JSON.parse(localStorage.getItem('attendee_profile_cache'))).toEqual(mockApiUser);
  });

  it('clears cache on logout', async () => {
    localStorage.setItem('attendee_profile_cache', JSON.stringify({ id: 1 }));
    
    api.refreshAuthSession.mockRejectedValue(new Error('Network Error'));
    authService.logout.mockResolvedValue();

    const { result } = renderHook(() => useAuth(), { wrapper });
    
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    await act(async () => {
      await result.current.logout();
    });

    expect(result.current.user).toBeNull();
    expect(localStorage.getItem('attendee_profile_cache')).toBeNull();
  });
});
