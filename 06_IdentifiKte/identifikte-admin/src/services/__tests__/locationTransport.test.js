import { describe, expect, it, vi } from 'vitest';
import { postNativeLocationWithAuth } from '../locationTransport';

const response = (status) => ({ status, data: {} });

describe('native background location authentication', () => {
  it('refreshes once after 401 and retries the identical sample with the new token', async () => {
    const ping = { latitude: 1, longitude: 2, accuracy: 3, timestamp: 'original-time' };
    const post = vi.fn().mockResolvedValueOnce(response(401)).mockResolvedValueOnce(response(200));
    const refresh = vi.fn().mockResolvedValue({ accessToken: 'new-access' });

    await expect(postNativeLocationWithAuth({
      post, refresh, getToken: () => 'old-access', url: '/api/events/e/location', ping,
    })).resolves.toEqual(response(200));

    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[0][0].data).toBe(ping);
    expect(post.mock.calls[1][0].data).toBe(ping);
    expect(post.mock.calls[0][0].headers.Authorization).toBe('Bearer old-access');
    expect(post.mock.calls[1][0].headers.Authorization).toBe('Bearer new-access');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not refresh or retry a 403', async () => {
    const post = vi.fn().mockResolvedValue(response(403));
    const refresh = vi.fn();

    await expect(postNativeLocationWithAuth({
      post, refresh, getToken: () => 'access', url: '/location', ping: {},
    })).rejects.toMatchObject({ status: 403 });

    expect(post).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('stops after one retry when authentication still fails', async () => {
    const post = vi.fn().mockResolvedValue(response(401));
    const refresh = vi.fn().mockResolvedValue({ accessToken: 'new-access' });

    await expect(postNativeLocationWithAuth({
      post, refresh, getToken: () => 'old-access', url: '/location', ping: {},
    })).rejects.toMatchObject({ status: 401 });

    expect(post).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not refresh on network failure and preserves the transport error', async () => {
    const networkError = new Error('network unavailable');
    const post = vi.fn().mockRejectedValue(networkError);
    const refresh = vi.fn();

    await expect(postNativeLocationWithAuth({
      post, refresh, getToken: () => 'access', url: '/location', ping: {},
    })).rejects.toBe(networkError);

    expect(post).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('preserves a location sample as a network failure when refresh cannot reach the API', async () => {
    const refreshNetworkError = new Error('network unavailable');
    const post = vi.fn().mockResolvedValue(response(401));
    const refresh = vi.fn().mockRejectedValue(refreshNetworkError);

    await expect(postNativeLocationWithAuth({
      post, refresh, getToken: () => 'old-access', url: '/location', ping: {},
    })).rejects.toBe(refreshNetworkError);

    expect(post).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('marks an invalid refresh session as an auth failure, not an offline success', async () => {
    const post = vi.fn().mockResolvedValue(response(401));
    const refresh = vi.fn().mockRejectedValue(Object.assign(new Error('invalid session'), { authFailure: true }));

    await expect(postNativeLocationWithAuth({
      post, refresh, getToken: () => 'old-access', url: '/location', ping: {},
    })).rejects.toMatchObject({ status: 401 });

    expect(post).toHaveBeenCalledTimes(1);
  });

  it('recognizes an Axios-shaped 401 and does not refresh after a 403 retry', async () => {
    const axios401 = Object.assign(new Error('unauthorized'), { response: { status: 401 } });
    const post = vi.fn().mockRejectedValueOnce(axios401).mockResolvedValueOnce(response(403));
    const refresh = vi.fn().mockResolvedValue({ accessToken: 'new-access' });

    await expect(postNativeLocationWithAuth({
      post, refresh, getToken: () => 'old-access', url: '/location', ping: {},
    })).rejects.toMatchObject({ status: 403 });

    expect(post).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
