import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LiveOperationsPage from '../LiveOperationsPage';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside data-testid="global-sidebar">Navegación</aside> }));
vi.mock('../../components/entitlements/FeatureGate', () => ({
  FeatureGate: ({ title, children }) => title === 'Vehículos' ? null : children,
}));
vi.mock('../../components/operations/AlertCenter', () => ({ AlertCenter: () => <div>Listado de alertas</div> }));
vi.mock('../../components/operations/OperationalTimeline', () => ({ OperationalTimeline: () => <section>Actividad operacional</section> }));
vi.mock('../OperationalMapPage', async () => {
  const React = await vi.importActual('react');
  return { default: ({ onSnapshotChange }) => {
    React.useEffect(() => onSnapshotChange?.({
      locations: [{ staff_id: 'staff-1', full_name: 'Cinthia', role: 'Checker', is_online: false, location_status: 'offline' }],
      checkpoints: [],
      activeCount: 1,
      onlineCount: 0,
      lastUpdate: null,
      connected: true,
      loading: false,
    }), [onSnapshotChange]);
    return <div data-testid="operational-map">Leaflet map</div>;
  } };
});
vi.mock('../../services/socket', () => ({
  createEventSocket: () => ({ on: vi.fn(), disconnect: vi.fn() }),
}));

const overview = {
  event: {
    id: 'event-1',
    name: '52.ª Peregrinación Juvenil a Luján',
    location: { name: 'Basílica de Luján', city: 'Luján' },
    status: 'active',
    start_date: '2026-10-03T13:00:00.000Z',
  },
  staff: { total: 2, live: 0, stale: 0, lost: 0, not_started: 2 },
  checkpoints: { total: 0, visited: 0, visits: 0 },
  alerts: { open: 0, acknowledged: 0, critical: 0 },
  incidents: { open: 0, in_progress: 0, critical: 0 },
  recentActivity: [],
};

describe('LiveOperationsPage command center', () => {
  beforeEach(() => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/operations/overview')) return Promise.resolve({ data: { data: overview } });
      if (url.endsWith('/incidents')) return Promise.resolve({ data: { data: { items: [] } } });
      if (url.endsWith('/operations/routes')) return Promise.resolve({ data: { data: { items: [] } } });
      if (url.endsWith('/settings/checkpoints')) return Promise.resolve({ data: { data: { checkpoints: [] } } });
      return Promise.resolve({ data: { data: {} } });
    });
  });

  it('renders one shell, one map heading and a tabbed operational panel', async () => {
    render(<MemoryRouter initialEntries={['/event/event-1/operations']}><Routes><Route path="/event/:eventId/operations" element={<LiveOperationsPage />} /></Routes></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Operación en vivo' })).toBeInTheDocument();
    expect(screen.getAllByTestId('global-sidebar')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { name: 'Mapa operativo' })).toHaveLength(1);
    expect(screen.getByRole('tab', { name: 'Staff' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Alertas' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Incidentes' })).toBeInTheDocument();
    expect(screen.getByText('Basílica de Luján · Luján')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('[object Object]');

    fireEvent.click(screen.getByRole('tab', { name: 'Alertas' }));
    await waitFor(() => expect(screen.getByText('Listado de alertas')).toBeVisible());
  });
});
