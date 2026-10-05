import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MagicLogin from '../MagicLogin';
import { useAuth } from '../../context/AuthContext';

const navigateMock = vi.fn();
const completeMagicLoginMock = vi.fn();
const regularLoginMock = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigateMock,
  useLocation: () => ({ search: '?token=synthetic-magic-token' }),
}));
vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));
vi.mock('../../context/authStatus', () => ({ AUTH_STATUS: { INITIALIZING: 'AUTH_INITIALIZING' } }));
vi.mock('../../components/layout/MobileShell', () => ({ MobileShell: ({ children }) => <div>{children}</div> }));
vi.mock('../../components/ui/Button', () => ({ Button: ({ children }) => <button>{children}</button> }));

describe('Magic Login session handoff', () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ completeMagicLogin: completeMagicLoginMock, login: regularLoginMock });
  });

  it('establishes session with returned access token before navigating to wallet', async () => {
    completeMagicLoginMock.mockResolvedValue({ id: 'attendee-1' });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { accessToken: 'synthetic-access-token' } }),
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<MagicLogin />);
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/wallet', { replace: true }));
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/attendee\/auth\/magic-login$/);
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(fetchMock.mock.calls[0][1].credentials).toBe('include');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ token: 'synthetic-magic-token' });
    expect(completeMagicLoginMock).toHaveBeenCalledWith('synthetic-access-token');
    expect(regularLoginMock).not.toHaveBeenCalled();
  });

  it('does not authenticate or navigate when magic token is rejected', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ success: false, error: { message: 'Invalid link' } }),
    }));
    render(<MagicLogin />);
    expect(await screen.findByText('Invalid link')).toBeInTheDocument();
    expect(completeMagicLoginMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });
});
