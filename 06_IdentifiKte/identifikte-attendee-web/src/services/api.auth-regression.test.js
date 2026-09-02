import { beforeEach, describe, expect, it, vi } from 'vitest';

const { post, instance } = vi.hoisted(() => ({
  post: vi.fn(),
  instance: {
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() },
    },
  },
}));

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => instance),
    post,
  },
}));

const loadApi = async () => import('./api');

describe('attendee web auth storage regression', () => {
  beforeEach(() => {
    vi.resetModules();
    post.mockReset();
    post.mockResolvedValue({ data: { data: { accessToken: 'cookie_access', user: null } } });
    localStorage.clear();
  });

  it('refreshes through the HttpOnly cookie without reading refreshToken from localStorage', async () => {
    localStorage.setItem('refreshToken', 'legacy-token-must-not-be-read');
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    const { refreshAuthSession } = await loadApi();

    const session = await refreshAuthSession();

    expect(session.accessToken).toBe('cookie_access');
    expect(post).toHaveBeenCalledWith(
      expect.stringContaining('/api/attendee/auth/refresh'),
      {},
      { withCredentials: true },
    );
    expect(getItem).not.toHaveBeenCalledWith('refreshToken');
    getItem.mockRestore();
  });
});
