import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NotificationProvider, useNotifications } from '../NotificationContext';

const authState = { user: { id: 'user-1', role: 'staff', staffId: 'staff-1', eventId: 'event-1', organizationId: 'org-1' } };
const socket = { on: vi.fn(), off: vi.fn(), disconnect: vi.fn() };

vi.mock('../../context/AuthContext', () => ({ useAuth: () => authState }));
vi.mock('../../services/api', () => ({ default: { get: vi.fn(), patch: vi.fn() } }));
vi.mock('../../services/socket', () => ({ createEventSocket: vi.fn(() => socket) }));

import api from '../../services/api';

function Probe() {
  const { items, unreadCount, markRead } = useNotifications();
  return <div><span data-testid="count">{unreadCount}</span><span data-testid="items">{items.map((item) => item.id).join(',')}</span><button onClick={() => markRead('n-1')}>read</button></div>;
}

describe('NotificationProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = { id: 'user-1', role: 'staff', staffId: 'staff-1', eventId: 'event-1', organizationId: 'org-1' };
    api.get.mockImplementation(() => Promise.resolve({ data: { data: { items: authState.user.id === 'user-1' ? [{ id: 'n-1', type: 'INCIDENT_ASSIGNED', eventId: 'event-1', incidentId: 'incident-1', title: 'Asignado', body: 'Incidente', createdAt: '2026-08-28T12:00:00Z', readAt: null }] : [] } } }));
    api.patch.mockResolvedValue({ data: { data: { notification: { id: 'n-1', readAt: '2026-08-28T12:01:00Z' } } } });
  });

  it('loads durable notifications, deduplicates realtime events and derives unread count', async () => {
    let handler;
    socket.on.mockImplementation((event, callback) => { if (event === 'notification.created') handler = callback; });
    render(<NotificationProvider><Probe /></NotificationProvider>);
    await waitFor(() => expect(screen.getByTestId('count')).toHaveTextContent('1'));

    act(() => handler({ id: 'n-1', readAt: null }));
    expect(screen.getByTestId('items')).toHaveTextContent('n-1');
    expect(screen.getByTestId('items').textContent.split(',')).toHaveLength(1);
  });

  it('persists mark-read and clears state when the authenticated account changes', async () => {
    const view = render(<NotificationProvider><Probe /></NotificationProvider>);
    await waitFor(() => expect(screen.getByTestId('items')).toHaveTextContent('n-1'));
    await act(async () => { screen.getByRole('button', { name: 'read' }).click(); });
    expect(api.patch).toHaveBeenCalledWith('/api/notifications/n-1/read');

    authState.user = { id: 'user-2', role: 'staff', staffId: 'staff-2', eventId: 'event-2', organizationId: 'org-1' };
    view.rerender(<NotificationProvider><Probe /></NotificationProvider>);
    await waitFor(() => expect(screen.getByTestId('items')).toHaveTextContent(''));
  });
});
