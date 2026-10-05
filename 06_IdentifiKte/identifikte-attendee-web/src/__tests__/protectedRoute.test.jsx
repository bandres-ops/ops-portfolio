import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AUTH_STATUS } from '../context/authStatus';
import { ProtectedRoute } from '../App';
import { useAuth } from '../context/AuthContext';

vi.mock('../context/AuthContext', () => ({ AuthProvider: ({ children }) => children, useAuth: vi.fn() }));
vi.mock('../pages/Splash', () => ({ default: () => <div>Session check loading</div> }));

const renderProtected = () => render(
  <MemoryRouter initialEntries={['/private']}>
    <Routes>
      <Route path="/private" element={<ProtectedRoute><div>Protected content</div></ProtectedRoute>} />
      <Route path="/login" element={<div>Login page</div>} />
    </Routes>
  </MemoryRouter>,
);

describe('ProtectedRoute session boundary', () => {
  it('shows loading and does not render protected content while initializing', async () => {
    useAuth.mockReturnValue({ status: AUTH_STATUS.INITIALIZING, user: null });
    renderProtected();
    expect(await screen.findByText('Session check loading')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('renders protected content only after confirmed session', () => {
    useAuth.mockReturnValue({ status: AUTH_STATUS.AUTHENTICATED, user: { id: 'attendee-1' } });
    renderProtected();
    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });

  it.each([AUTH_STATUS.UNAUTHENTICATED, AUTH_STATUS.NETWORK_ERROR])('redirects %s without rendering protected content', async (status) => {
    useAuth.mockReturnValue({ status, user: { id: 'legacy-only-user' } });
    renderProtected();
    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });
});
