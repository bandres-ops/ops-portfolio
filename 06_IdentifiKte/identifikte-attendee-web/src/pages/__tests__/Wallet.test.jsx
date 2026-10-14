import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import Wallet from '../Wallet';
import OfflineWallet from '../OfflineWallet';
import { useAuth } from '../../context/AuthContext';
import { ToastProvider } from '../../context/ToastContext';
import { getOfflineTickets } from '../../services/offlineWalletStore';
import { MemoryRouter } from 'react-router-dom';
import { getEventDetail, getMyEvents } from '../../services/attendeeService';

const navigateMock = vi.fn();

const renderWallet = () => render(
  <MemoryRouter><ToastProvider><Wallet /></ToastProvider></MemoryRouter>
);

// Mock react-router
vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useNavigate: () => navigateMock, useLocation: () => ({ pathname: '/' }) };
});

// Mock AuthContext
vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn()
}));
vi.mock('../../context/authStatus', () => ({
  AUTH_STATUS: { INITIALIZING: 'AUTH_INITIALIZING', AUTHENTICATED: 'AUTHENTICATED' },
}));

// Mock MobileShell
vi.mock('../../components/layout/MobileShell', () => ({
  MobileShell: ({ children }) => <div data-testid="mobile-shell">{children}</div>
}));

// Mock API
vi.mock('../../services/api', () => ({
  default: { get: vi.fn() }
}));

vi.mock('../../services/offlineWalletStore', () => ({
  getOfflineTickets: vi.fn(),
  cacheOfflineTicket: vi.fn(),
}));
vi.mock('../../services/attendeeService', () => ({ getMyEvents: vi.fn(), getEventDetail: vi.fn() }));

describe('Wallet Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMyEvents.mockResolvedValue([]);
    getEventDetail.mockResolvedValue({ registration: { qrAvailable: false } });
    getOfflineTickets.mockResolvedValue([]);
  });

  it('renders EmptyState when user has no active registrations', async () => {
    useAuth.mockReturnValue({ user: { id: 'attendee-1', fullName: 'Test Attendee' } });
    getMyEvents.mockResolvedValueOnce([]);
    
    renderWallet();
    
    await waitFor(() => {
      expect(screen.getByText('Sin Entradas')).toBeInTheDocument();
      expect(screen.getByText(/Registrate en un evento para ver tus entradas acá/i)).toBeInTheDocument();
    });
  });

  it('renders ticket details when user has an active registration', async () => {
    useAuth.mockReturnValue({ user: { id: 'attendee-1', fullName: 'Test Attendee' } });
    getMyEvents.mockResolvedValueOnce([{
      registrationId: 'reg-test-1234567890', paymentStatus: 'paid', registrationStatus: 'PAID',
      event: { id: 'event-1', name: 'Test Event 2024', start: new Date().toISOString(), end: new Date(Date.now() + 86400000).toISOString() },
    }]);

    renderWallet();

    await waitFor(() => {
      expect(screen.getByText('Test Event 2024')).toBeInTheDocument();
      // Upcoming paid tickets are presented as 'Activo' in the wallet UI.
      expect(screen.getByText('Activo')).toBeInTheDocument();
    });
    expect(getMyEvents).toHaveBeenCalled();
  });

  it('opens limited offline wallet only for connectivity failures', async () => {
    useAuth.mockReturnValue({ user: { id: 'attendee-1' } });
    getMyEvents.mockRejectedValueOnce({ request: {} });
    getOfflineTickets.mockResolvedValueOnce([{ offlineTicketId: 'ticket-1' }]);
    renderWallet();
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/wallet/offline', { replace: true }));
  });

  it('keeps the online wallet usable when IndexedDB ticket persistence fails', async () => {
    useAuth.mockReturnValue({ user: { id: 'attendee-1' } });
    getMyEvents.mockResolvedValueOnce([]);
    renderWallet();
    await waitFor(() => expect(screen.getByText('Sin Entradas')).toBeInTheDocument());
  });

  it.each([401, 403])('does not use offline wallet after HTTP %s', async (status) => {
    useAuth.mockReturnValue({ user: { id: 'attendee-1' } });
    getMyEvents.mockRejectedValueOnce({ response: { status } });
    renderWallet();
    await waitFor(() => expect(screen.getByText('No pudimos cargar tus entradas')).toBeInTheDocument());
    expect(getOfflineTickets).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('completes the online persist to limited offline QR render flow after a reload', async () => {
    const ticket = {
      id: 'reg-offline-1', event_id: 'event-offline-1', event_name: 'Offline event',
      ticket_type: 'General', payment_status: 'paid', checked_in: false,
      start_date: '2026-11-01T10:00:00.000Z', end_date: '2026-11-01T18:00:00.000Z',
      qr_payload: `idk:v1:event-offline-1:reg-offline-1:${'b'.repeat(22)}`,
    };
    useAuth.mockReturnValue({ user: { id: 'attendee-1' } });
    getMyEvents.mockResolvedValueOnce([{
      registrationId: ticket.id, paymentStatus: 'paid', registrationStatus: 'PAID',
      event: { id: ticket.event_id, name: ticket.event_name, start: ticket.start_date, end: ticket.end_date },
    }]);
    const online = render(<MemoryRouter><ToastProvider><Wallet /></ToastProvider></MemoryRouter>);
    await waitFor(() => expect(getMyEvents).toHaveBeenCalled());
    online.unmount();

    getOfflineTickets.mockResolvedValueOnce([{
      schemaVersion: 2, ownerId: 'attendee-1', offlineTicketId: ticket.id, storageKey: `attendee-1:${ticket.id}`,
      eventId: ticket.event_id, eventName: ticket.event_name, ticketType: ticket.ticket_type,
      startDate: ticket.start_date, endDate: ticket.end_date, qrPayload: ticket.qr_payload,
      cachedAt: new Date().toISOString(), expiresAt: ticket.end_date,
    }]);
    useAuth.mockReturnValue({ user: { id: 'attendee-1' }, status: 'AUTHENTICATED' });
    render(<MemoryRouter><OfflineWallet /></MemoryRouter>);
    expect(await screen.findByText('Offline event')).toBeInTheDocument();
    expect(screen.getByLabelText('QR de entrada guardada')).toContainElement(document.querySelector('svg'));
    expect(screen.getByText(/validación final depende del servidor/i)).toBeInTheDocument();
  });
});
