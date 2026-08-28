import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Wallet from '../Wallet';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { ToastProvider } from '../../context/ToastContext';

const renderWallet = () => render(
  <ToastProvider>
    <Wallet />
  </ToastProvider>
);

// Mock react-router
vi.mock('react-router-dom', () => ({
  Link: ({ children }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/' })
}));

// Mock AuthContext
vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn()
}));

// Mock MobileShell
vi.mock('../../components/layout/MobileShell', () => ({
  MobileShell: ({ children }) => <div data-testid="mobile-shell">{children}</div>
}));

// Mock API
vi.mock('../../services/api', () => ({
  default: { get: vi.fn() }
}));

describe('Wallet Page', () => {
  it('renders EmptyState when user has no active registrations', async () => {
    useAuth.mockReturnValue({ user: { fullName: 'Test Attendee' } });
    api.get.mockResolvedValueOnce({ data: { data: { allPurchases: [] } } });
    
    renderWallet();
    
    await waitFor(() => {
      expect(screen.getByText('Sin Entradas')).toBeInTheDocument();
      expect(screen.getByText(/Registrate en un evento para ver tus entradas acá/i)).toBeInTheDocument();
    });
  });

  it('renders ticket details when user has an active registration', async () => {
    useAuth.mockReturnValue({ user: { fullName: 'Test Attendee' } });
    api.get.mockResolvedValueOnce({
      data: {
        data: {
          allPurchases: [
            {
              id: 'reg-test-1234567890',
              payment_status: 'paid',
              event_name: 'Test Event 2024',
              start_date: new Date().toISOString()
            }
          ]
        }
      }
    });

    renderWallet();

    await waitFor(() => {
      expect(screen.getByText('Test Event 2024')).toBeInTheDocument();
      // Upcoming paid tickets are presented as 'Activo' in the wallet UI.
      expect(screen.getByText('Activo')).toBeInTheDocument();
    });
  });
});
