import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LiveOperationsPage from '../LiveOperationsPage';
import api from '../../services/api';

const { socketMock } = vi.hoisted(() => {
  const listeners = new Map();
  let socket;
  socket = {
    on: vi.fn((event, listener) => {
      const handlers = listeners.get(event) || new Set();
      handlers.add(listener);
      listeners.set(event, handlers);
      return socket;
    }),
    off: vi.fn((event, listener) => {
      if (listener === undefined) listeners.delete(event);
      else {
        const handlers = listeners.get(event);
        handlers?.delete(listener);
        if (handlers?.size === 0) listeners.delete(event);
      }
      return socket;
    }),
    disconnect: vi.fn(() => socket),
    emit(event, payload) {
      listeners.get(event)?.forEach((listener) => listener(payload));
      return socket;
    },
    listenerCount: () => [...listeners.values()].reduce((count, handlers) => count + handlers.size, 0),
    reset() {
      listeners.clear();
      vi.clearAllMocks();
    },
  };
  return { socketMock: socket };
});

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside data-testid="global-sidebar">Navegación</aside> }));
vi.mock('../../components/entitlements/FeatureGate', () => ({ FeatureGate: ({ children }) => children }));
vi.mock('../../hooks/useFeatureEntitlement', () => ({
  useFeatureEntitlement: (_eventId, feature) => ({ status: 'ready', allowed: feature !== 'VEHICLE_TRACKING', retry: vi.fn() }),
}));
vi.mock('../../components/operations/AlertCenter', () => ({ AlertCenter: () => <div>Listado de alertas</div> }));
vi.mock('../../components/operations/OperationalTimeline', () => ({ OperationalTimeline: () => <section>Actividad operacional completa</section> }));
vi.mock('../OperationalMapPage', () => ({ default: ({ navigatorMode }) => <div data-testid="operational-map">Mapa {navigatorMode || 'operativo'}</div> }));
vi.mock('../../services/socket', () => ({ createEventSocket: () => socketMock }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { permissions: { 'location.update': false } } }) }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

const overview = {
  event: { id: 'event-1', name: '52.ª Peregrinación Juvenil a Luján', location: { name: 'Basílica de Luján', city: 'Luján' }, status: 'active', start_date: '2026-10-03T13:00:00.000Z' },
  staff: { total: 2, live: 0, stale: 0, lost: 0, not_started: 2 },
  checkpoints: { total: 0, visited: 0, visits: 0 },
  alerts: { open: 0, acknowledged: 0, critical: 0 },
  incidents: { open: 0, in_progress: 0, critical: 0 },
  recentActivity: [],
};

function renderRoute(path) {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/event/:eventId/operations/*" element={<LiveOperationsPage />} /></Routes></MemoryRouter>);
}

describe('LiveOperationsPage module navigation', () => {
  beforeEach(() => {
    socketMock.reset();
    api.get.mockReset();
    api.get.mockImplementation((url) => {
      if (url.endsWith('/operations/overview')) return Promise.resolve({ data: { data: overview } });
      if (url.endsWith('/incidents')) return Promise.resolve({ data: { data: { items: [] } } });
      if (url.endsWith('/operations/routes')) return Promise.resolve({ data: { data: { items: [] } } });
      if (url.endsWith('/settings/checkpoints')) return Promise.resolve({ data: { data: { checkpoints: [] } } });
      return Promise.resolve({ data: { data: {} } });
    });
  });

  it('renders a bounded overview without mounting full child views', async () => {
    renderRoute('/event/event-1/operations');
    expect(await screen.findByRole('heading', { name: 'Operación en vivo' })).toBeInTheDocument();
    expect(screen.getAllByTestId('global-sidebar')).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Secciones de Operación en vivo' })).toBeInTheDocument();
    expect(screen.getByText('Basílica de Luján · Luján')).toBeInTheDocument();
    expect(screen.queryByTestId('operational-map')).not.toBeInTheDocument();
    expect(screen.queryByText('Listado de alertas')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('[object Object]');
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/events/event-1/operations/overview'));
    expect(api.get.mock.calls.some(([url]) => url.endsWith('/incidents'))).toBe(false);
    expect(api.get.mock.calls.some(([url]) => url.endsWith('/operations/routes'))).toBe(false);
  });

  it('supports a direct map URL and mounts the map only there', async () => {
    renderRoute('/event/event-1/operations/map');
    expect(await screen.findByTestId('operational-map')).toHaveTextContent('Mapa operativo');
    expect(screen.getAllByTestId('global-sidebar')).toHaveLength(1);
  });

  it('opens checkpoint management on the operational map without creating a second map', async () => {
    renderRoute('/event/event-1/operations/checkpoints');
    expect(await screen.findByTestId('operational-map')).toHaveTextContent('Mapa operativo');
    expect(screen.queryByRole('link', { name: /Checkpoints/i })).not.toBeInTheDocument();
    expect(screen.getAllByTestId('global-sidebar')).toHaveLength(1);
  });

  it('isolates the Enterprise upgrade to Vehicles without vehicle API calls', async () => {
    renderRoute('/event/event-1/operations/vehicles');
    expect(await screen.findByRole('heading', { name: 'Vehículos' })).toBeInTheDocument();
    expect(screen.getByText(/Vehicle Tracking permite/)).toBeInTheDocument();
    expect(api.get.mock.calls.some(([url]) => url.includes('/operations/vehicles'))).toBe(false);
    expect(screen.getAllByTestId('global-sidebar')).toHaveLength(1);
  });

  it('loads dedicated activity content from its URL', async () => {
    renderRoute('/event/event-1/operations/activity');
    expect(await screen.findByText('Actividad operacional completa')).toBeInTheDocument();
  });

  it('removes socket listeners when the page unmounts', async () => {
    const { unmount } = renderRoute('/event/event-1/operations');
    expect(await screen.findByRole('heading', { name: 'Operación en vivo' })).toBeInTheDocument();
    expect(socketMock.listenerCount()).toBeGreaterThan(0);

    unmount();

    expect(socketMock.listenerCount()).toBe(0);
    expect(socketMock.off).toHaveBeenCalled();
    expect(socketMock.disconnect).toHaveBeenCalled();
  });
});
