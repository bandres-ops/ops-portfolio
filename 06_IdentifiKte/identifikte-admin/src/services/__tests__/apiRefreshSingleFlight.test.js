import { beforeEach, describe, expect, it, vi } from 'vitest';

const axiosMock = vi.hoisted(() => {
  const client = { interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } };
  return { post: vi.fn(), create: vi.fn(() => client) };
});
const tokenStore = vi.hoisted(() => ({ setAccessToken: vi.fn(), clearAccessToken: vi.fn() }));
const nativeSession = vi.hoisted(() => ({
  getNativeRefreshToken: vi.fn(),
  isNativeMobileApp: vi.fn(),
  setNativeRefreshToken: vi.fn(),
  setNativeOfflineIdentity: vi.fn(),
  clearNativeRefreshToken: vi.fn(),
}));

vi.mock('axios', () => ({ default: axiosMock }));
vi.mock('../authTokenStore', () => tokenStore);
vi.mock('../nativeAuthSession', () => nativeSession);

describe('refreshAuthSession single-flight', () => {
  beforeEach(() => {
    vi.resetModules();
    axiosMock.post.mockReset();
    tokenStore.setAccessToken.mockReset();
    tokenStore.clearAccessToken.mockReset();
    nativeSession.getNativeRefreshToken.mockReset();
    nativeSession.isNativeMobileApp.mockReset();
    nativeSession.setNativeRefreshToken.mockReset();
    nativeSession.setNativeOfflineIdentity.mockReset();
    nativeSession.clearNativeRefreshToken.mockReset();
    nativeSession.getNativeRefreshToken.mockResolvedValue('old-refresh');
    nativeSession.isNativeMobileApp.mockReturnValue(true);
    nativeSession.setNativeRefreshToken.mockResolvedValue(undefined);
    nativeSession.setNativeOfflineIdentity.mockResolvedValue(undefined);
    nativeSession.clearNativeRefreshToken.mockResolvedValue(undefined);
  });

  it('shares one rotating native refresh across concurrent callers', async () => {
    let resolveRefresh;
    axiosMock.post.mockReturnValue(new Promise((resolve) => { resolveRefresh = resolve; }));
    const { refreshAuthSession } = await import('../api');

    const first = refreshAuthSession();
    const second = refreshAuthSession();
    await vi.waitFor(() => expect(axiosMock.post).toHaveBeenCalledTimes(1));
    resolveRefresh({ data: { data: {
      accessToken: 'fresh-access',
      tokens: { accessToken: 'fresh-access', refreshToken: 'rotated-refresh' },
      user: { id: 'synthetic-user', organizationId: 'synthetic-org', role: 'STAFF' },
    } } });

    const sessions = await Promise.all([first, second]);
    expect(sessions[0].accessToken).toBe('fresh-access');
    expect(sessions[1].accessToken).toBe('fresh-access');
    expect(axiosMock.post).toHaveBeenCalledTimes(1);
    expect(nativeSession.setNativeRefreshToken).toHaveBeenCalledTimes(1);
    expect(nativeSession.setNativeRefreshToken).toHaveBeenCalledWith('rotated-refresh');
    expect(nativeSession.setNativeOfflineIdentity).toHaveBeenCalledWith(expect.objectContaining({ id: 'synthetic-user' }));
    expect(tokenStore.setAccessToken).toHaveBeenCalledWith('fresh-access');
  });

  it('shares a failed refresh instead of starting a parallel retry', async () => {
    const refreshFailure = Object.assign(new Error('refresh rejected'), { response: { status: 401 } });
    axiosMock.post.mockRejectedValue(refreshFailure);
    const { refreshAuthSession } = await import('../api');

    const results = await Promise.allSettled([refreshAuthSession(), refreshAuthSession()]);
    expect(results.every((result) => result.status === 'rejected')).toBe(true);
    expect(axiosMock.post).toHaveBeenCalledTimes(1);
  });

  it('does not publish a new access token if secure rotation persistence fails', async () => {
    axiosMock.post.mockResolvedValue({ data: { data: {
      accessToken: 'fresh-access',
      tokens: { accessToken: 'fresh-access', refreshToken: 'rotated-refresh' },
    } } });
    nativeSession.setNativeRefreshToken.mockRejectedValue(new Error('secure write failed'));
    const { refreshAuthSession } = await import('../api');

    await expect(refreshAuthSession()).rejects.toThrow('Native secure session storage failed.');
    expect(tokenStore.setAccessToken).not.toHaveBeenCalled();
    expect(tokenStore.clearAccessToken).toHaveBeenCalledTimes(1);
    expect(nativeSession.clearNativeRefreshToken).toHaveBeenCalledTimes(1);
  });

  it('rejects a refresh response without an access token', async () => {
    axiosMock.post.mockResolvedValue({ data: { data: { user: { id: 'synthetic-user' } } } });
    const { refreshAuthSession } = await import('../api');

    await expect(refreshAuthSession()).rejects.toThrow('Refresh did not establish an authenticated session.');
    expect(tokenStore.setAccessToken).not.toHaveBeenCalled();
    expect(nativeSession.clearNativeRefreshToken).toHaveBeenCalledTimes(1);
  });

  it('rejects a refresh response without an access token', async () => {
    axiosMock.post.mockResolvedValue({ data: { data: { user: { id: 'synthetic-user' } } } });
    const { refreshAuthSession } = await import('../api');

    await expect(refreshAuthSession()).rejects.toThrow('Refresh did not establish an authenticated session.');
    expect(tokenStore.setAccessToken).not.toHaveBeenCalled();
    expect(nativeSession.clearNativeRefreshToken).toHaveBeenCalledTimes(1);
  });
});
