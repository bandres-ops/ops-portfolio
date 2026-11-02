import { act, render, screen, waitFor } from '@testing-library/react';
import { forwardRef, useImperativeHandle } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../AuthContext';

const mocks = vi.hoisted(() => ({
  apiPost: vi.fn(),
  refreshAuthSession: vi.fn(),
  beginLogout: vi.fn(),
  completeLogin: vi.fn(),
  setAccessToken: vi.fn(),
  clearAccessToken: vi.fn(),
  setNativeRefreshToken: vi.fn(),
  setNativeOfflineIdentity: vi.fn(),
  getNativeOfflineIdentity: vi.fn(),
  clearNativeRefreshToken: vi.fn(),
  isolateOfflineScannerOwner: vi.fn(),
  revokePushDevice: vi.fn(),
  clearPushUser: vi.fn(),
}));

vi.mock('../../services/api', () => ({
  default: { post: mocks.apiPost },
  beginLogout: mocks.beginLogout,
  completeLogin: mocks.completeLogin,
  refreshAuthSession: mocks.refreshAuthSession,
}));
vi.mock('../../services/authTokenStore', () => ({
  setAccessToken: mocks.setAccessToken,
  clearAccessToken: mocks.clearAccessToken,
}));
vi.mock('../../services/nativeAuthSession', () => ({
  setNativeRefreshToken: mocks.setNativeRefreshToken,
  setNativeOfflineIdentity: mocks.setNativeOfflineIdentity,
  getNativeOfflineIdentity: mocks.getNativeOfflineIdentity,
  clearNativeRefreshToken: mocks.clearNativeRefreshToken,
}));
vi.mock('../../services/offlineScannerStore', () => ({ isolateOfflineScannerOwner: mocks.isolateOfflineScannerOwner }));
vi.mock('../../services/pushNotifications', () => ({
  revokePushDevice: mocks.revokePushDevice,
  clearPushUser: mocks.clearPushUser,
}));

const CaptureAuth = forwardRef(function CaptureAuth(_props, ref) {
  const auth = useAuth();
  useImperativeHandle(ref, () => auth, [auth]);
  return <output>{auth.loading ? 'loading' : (auth.user?.id || 'signed-out')}</output>;
});

describe('native auth token lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mocks.refreshAuthSession.mockResolvedValue({ accessToken: null, user: null });
    mocks.apiPost.mockReset();
    mocks.setNativeRefreshToken.mockResolvedValue(undefined);
    mocks.setNativeOfflineIdentity.mockResolvedValue(undefined);
    mocks.getNativeOfflineIdentity.mockResolvedValue(null);
    mocks.clearNativeRefreshToken.mockResolvedValue(undefined);
    mocks.isolateOfflineScannerOwner.mockResolvedValue({ pending: 0 });
    mocks.revokePushDevice.mockResolvedValue(undefined);
  });

  it('writes login refresh tokens to native secure storage before publishing the access token', async () => {
    mocks.apiPost.mockResolvedValue({ data: { data: {
      accessToken: 'synthetic-access',
      tokens: { accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh' },
      user: { id: 'synthetic-user', organizationId: 'synthetic-org', role: 'STAFF' },
    } } });
    const authRef = { current: null };
    render(<AuthProvider><CaptureAuth ref={authRef} /></AuthProvider>);
    await waitFor(() => expect(authRef.current.loading).toBe(false));

    await act(async () => { await authRef.current.login('synthetic@example.test', 'synthetic-password'); });

    expect(mocks.setNativeRefreshToken).toHaveBeenCalledWith('synthetic-refresh');
    expect(mocks.setNativeOfflineIdentity).toHaveBeenCalledWith(expect.objectContaining({ id: 'synthetic-user', organizationId: 'synthetic-org' }));
    expect(mocks.setNativeRefreshToken.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.setAccessToken.mock.invocationCallOrder[0]);
    expect(screen.getByText('synthetic-user')).toBeTruthy();
  });

  it('does not install a native login session when secure storage is unavailable', async () => {
    mocks.apiPost.mockResolvedValue({ data: { data: {
      accessToken: 'synthetic-access',
      tokens: { accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh' },
      user: { id: 'synthetic-user', organizationId: 'synthetic-org', role: 'STAFF' },
    } } });
    mocks.setNativeRefreshToken.mockRejectedValue(new Error('Native secure session storage failed.'));
    const authRef = { current: null };
    render(<AuthProvider><CaptureAuth ref={authRef} /></AuthProvider>);
    await waitFor(() => expect(authRef.current.loading).toBe(false));

    await act(async () => {
      await expect(authRef.current.login('synthetic@example.test', 'synthetic-password'))
        .rejects.toThrow('Native secure session storage failed.');
    });

    expect(mocks.completeLogin).not.toHaveBeenCalled();
    expect(mocks.setAccessToken).not.toHaveBeenCalled();
    expect(screen.getByText('signed-out')).toBeTruthy();
  });

  it('does not install an MFA session when secure storage is unavailable', async () => {
    mocks.apiPost.mockResolvedValueOnce({ data: { data: { mfaRequired: true, challengeToken: 'synthetic-challenge' } } });
    const authRef = { current: null };
    render(<AuthProvider><CaptureAuth ref={authRef} /></AuthProvider>);
    await waitFor(() => expect(authRef.current.loading).toBe(false));

    let challenge;
    await act(async () => {
      challenge = await authRef.current.login('synthetic@example.test', 'synthetic-password');
    });
    expect(challenge.mfaRequired).toBe(true);

    mocks.apiPost.mockResolvedValueOnce({ data: { data: {
      accessToken: 'synthetic-access',
      tokens: { accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh' },
      user: { id: 'synthetic-user', organizationId: 'synthetic-org', role: 'STAFF' },
    } } });
    mocks.setNativeRefreshToken.mockRejectedValue(new Error('Native secure session storage failed.'));

    await act(async () => {
      await expect(authRef.current.verifyMfa('synthetic-challenge', '000000'))
        .rejects.toThrow('Native secure session storage failed.');
    });

    expect(mocks.completeLogin).not.toHaveBeenCalled();
    expect(mocks.setAccessToken).not.toHaveBeenCalled();
    expect(screen.getByText('signed-out')).toBeTruthy();
  });

  it('continues local logout cleanup when secure deletion is unavailable', async () => {
    mocks.refreshAuthSession.mockResolvedValue({ accessToken: 'in-memory', user: { id: 'synthetic-user', organizationId: 'synthetic-org', role: 'STAFF' } });
    mocks.apiPost.mockResolvedValue({ data: { success: true } });
    mocks.clearNativeRefreshToken.mockRejectedValue(new Error('secure storage unavailable'));
    const authRef = { current: null };
    localStorage.setItem('CapacitorStorage.identifikte:location:v1:synthetic-org:synthetic-user:event-1', '[{"latitude":1}]');
    localStorage.setItem('unscoped-ui-state', 'remove-me');
    render(<AuthProvider><CaptureAuth ref={authRef} /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('synthetic-user')).toBeTruthy());

    await act(async () => { await authRef.current.logout(false); });

    expect(mocks.beginLogout).toHaveBeenCalledTimes(1);
    expect(mocks.clearAccessToken).toHaveBeenCalledTimes(1);
    expect(mocks.clearNativeRefreshToken).toHaveBeenCalledTimes(1);
    expect(mocks.clearPushUser).toHaveBeenCalledTimes(1);
    expect(mocks.isolateOfflineScannerOwner).toHaveBeenCalledWith({ organizationId: 'synthetic-org', userId: 'synthetic-user' });
    expect(localStorage.getItem('CapacitorStorage.identifikte:location:v1:synthetic-org:synthetic-user:event-1')).toBe('[{"latitude":1}]');
    expect(localStorage.getItem('unscoped-ui-state')).toBeNull();
    expect(screen.getByText('signed-out')).toBeTruthy();
  });

  it('removes the authenticated UI when refresh reports an invalid session', async () => {
    mocks.refreshAuthSession.mockResolvedValue({ accessToken: 'in-memory', user: { id: 'synthetic-user', organizationId: 'synthetic-org', role: 'STAFF' } });
    render(<AuthProvider><CaptureAuth /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('synthetic-user')).toBeTruthy());

    await act(async () => { window.dispatchEvent(new Event('identifikte:auth-invalid')); });

    expect(mocks.clearAccessToken).toHaveBeenCalledTimes(1);
    expect(screen.getByText('signed-out')).toBeTruthy();
  });

  it('restores only a server-verified owner after an offline restart', async () => {
    mocks.refreshAuthSession.mockRejectedValue(new Error('network unavailable'));
    mocks.getNativeOfflineIdentity.mockResolvedValue({
      version: 1,
      id: 'user-a',
      organizationId: 'org-a',
      role: 'STAFF',
      verifiedAt: 1,
    });

    render(<AuthProvider><CaptureAuth /></AuthProvider>);

    await waitFor(() => expect(screen.getByText('user-a')).toBeTruthy());
    expect(mocks.getNativeOfflineIdentity).toHaveBeenCalledTimes(1);
  });

  it('does not restore an offline owner after an authentication rejection', async () => {
    const error = new Error('unauthorized');
    error.response = { status: 401 };
    mocks.refreshAuthSession.mockRejectedValue(error);
    mocks.getNativeOfflineIdentity.mockResolvedValue({ id: 'user-a', organizationId: 'org-a', role: 'STAFF' });

    render(<AuthProvider><CaptureAuth /></AuthProvider>);

    await waitFor(() => expect(screen.getByText('signed-out')).toBeTruthy());
    expect(mocks.getNativeOfflineIdentity).not.toHaveBeenCalled();
  });
});
