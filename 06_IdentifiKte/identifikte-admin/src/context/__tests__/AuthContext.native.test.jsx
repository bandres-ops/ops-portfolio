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
  clearNativeRefreshToken: vi.fn(),
  clearLocationQueuesForUser: vi.fn(),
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
  clearNativeRefreshToken: mocks.clearNativeRefreshToken,
}));
vi.mock('../../utils/locationQueue', () => ({ clearLocationQueuesForUser: mocks.clearLocationQueuesForUser }));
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
    mocks.refreshAuthSession.mockResolvedValue({ accessToken: null, user: null });
    mocks.apiPost.mockReset();
    mocks.setNativeRefreshToken.mockResolvedValue(undefined);
    mocks.clearNativeRefreshToken.mockResolvedValue(undefined);
    mocks.clearLocationQueuesForUser.mockResolvedValue(undefined);
    mocks.revokePushDevice.mockResolvedValue(undefined);
  });

  it('writes login refresh tokens to native secure storage before publishing the access token', async () => {
    mocks.apiPost.mockResolvedValue({ data: { data: {
      accessToken: 'synthetic-access',
      tokens: { accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh' },
      user: { id: 'synthetic-user' },
    } } });
    const authRef = { current: null };
    render(<AuthProvider><CaptureAuth ref={authRef} /></AuthProvider>);
    await waitFor(() => expect(authRef.current.loading).toBe(false));

    await act(async () => { await authRef.current.login('synthetic@example.test', 'synthetic-password'); });

    expect(mocks.setNativeRefreshToken).toHaveBeenCalledWith('synthetic-refresh');
    expect(mocks.setNativeRefreshToken.mock.invocationCallOrder[0])
      .toBeLessThan(mocks.setAccessToken.mock.invocationCallOrder[0]);
    expect(screen.getByText('synthetic-user')).toBeTruthy();
  });

  it('does not install a native login session when secure storage is unavailable', async () => {
    mocks.apiPost.mockResolvedValue({ data: { data: {
      accessToken: 'synthetic-access',
      tokens: { accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh' },
      user: { id: 'synthetic-user' },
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
      user: { id: 'synthetic-user' },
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
    mocks.refreshAuthSession.mockResolvedValue({ accessToken: 'in-memory', user: { id: 'synthetic-user' } });
    mocks.apiPost.mockResolvedValue({ data: { success: true } });
    mocks.clearNativeRefreshToken.mockRejectedValue(new Error('secure storage unavailable'));
    const authRef = { current: null };
    render(<AuthProvider><CaptureAuth ref={authRef} /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('synthetic-user')).toBeTruthy());

    await act(async () => { await authRef.current.logout(false); });

    expect(mocks.beginLogout).toHaveBeenCalledTimes(1);
    expect(mocks.clearAccessToken).toHaveBeenCalledTimes(1);
    expect(mocks.clearNativeRefreshToken).toHaveBeenCalledTimes(1);
    expect(mocks.clearPushUser).toHaveBeenCalledTimes(1);
    expect(screen.getByText('signed-out')).toBeTruthy();
  });

  it('removes the authenticated UI when refresh reports an invalid session', async () => {
    mocks.refreshAuthSession.mockResolvedValue({ accessToken: 'in-memory', user: { id: 'synthetic-user' } });
    render(<AuthProvider><CaptureAuth /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('synthetic-user')).toBeTruthy());

    await act(async () => { window.dispatchEvent(new Event('identifikte:auth-invalid')); });

    expect(mocks.clearAccessToken).toHaveBeenCalledTimes(1);
    expect(screen.getByText('signed-out')).toBeTruthy();
  });
});
