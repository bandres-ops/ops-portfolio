import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Wallet from '../Wallet';
import { useAuth } from '../../context/AuthContext';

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

describe('Wallet Page', () => {
  it('renders EmptyState when user has no active registrations', () => {
    useAuth.mockReturnValue({ user: { Registrations: [] } });
    
    render(<Wallet />);
    
    expect(screen.getByText('Sin Entradas Activas')).toBeInTheDocument();
    expect(screen.getByText(/No tienes ningún código QR para mostrar/i)).toBeInTheDocument();
  });

  it('renders QR code and ticket details when user has an active registration', () => {
    useAuth.mockReturnValue({
      user: {
        fullName: 'Test Attendee',
        Registrations: [
          {
            id: 'reg-test-1234567890',
            status: 'paid',
            Event: { name: 'Test Event 2024' }
          }
        ]
      }
    });

    render(<Wallet />);

    expect(screen.getByText('Test Event 2024')).toBeInTheDocument();
    expect(screen.getByText('paid')).toBeInTheDocument();
    expect(screen.getByText('Muestra este código')).toBeInTheDocument();
    expect(screen.getByText('Test Attendee')).toBeInTheDocument();
    expect(screen.getByText('ID: REG-TEST-1234')).toBeInTheDocument();
  });
});
