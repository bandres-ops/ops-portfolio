import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OperationalMapPage from '../OperationalMapPage';
import api from '../../services/api';

const { toast, snapshot } = vi.hoisted(() => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() }, snapshot: vi.fn(),
}));
vi.mock('../../services/api', () => ({ default: { get: vi.fn(), patch: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
vi.mock('../../services/socket', () => ({ createEventSocket: () => ({ on: vi.fn(), off: vi.fn(), disconnect: vi.fn() }) }));
vi.mock('../../utils/checkpointAlerts', () => ({ subscribeToCheckpointAlerts: () => vi.fn(), handleCheckpointEntry: vi.fn() }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'owner', permissions: { '*': true } } }) }));
vi.mock('../../hooks/useFeatureEntitlement', () => ({ useFeatureEntitlement: () => ({ status: 'ready', allowed: true, retry: vi.fn() }) }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));
vi.mock('../../components/ui/MapSearch', () => ({ MapSearch: () => <div>Buscador de mapa</div> }));
vi.mock('../../components/operations/OperationalMapCanvas', () => ({ default: props => <div data-testid="canvas" data-staff={props.mappedStaff.length} /> }));

const staff = { staff_id: 'staff-1', full_name: 'Staff de prueba', latitude: null, longitude: null };
const checkpoint = { id: 'cp-1', name: 'Punto de prueba', lat: -34.6, lng: -58.4, radius: 50 };
beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async url => {
    if (url.endsWith('/locations')) return { data: { data: { locations: [staff] } } };
    if (url.endsWith('/settings/checkpoints')) return { data: { data: { checkpoints: [checkpoint] } } };
    return { data: { data: { items: [] } } };
  });
});

function mount(props = {}) {
  return render(<MemoryRouter initialEntries={['/event/event-1/map']}><Routes>
    <Route path="/event/:eventId/map" element={<OperationalMapPage onSnapshotChange={snapshot} {...props} />} />
  </Routes></MemoryRouter>);
}

describe('operational page composition', () => {
  it('loads the same endpoints, publishes the snapshot and opens checkpoints', async () => {
    mount();
    expect(await screen.findByRole('heading', { name: 'Mapa Operativo' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('canvas')).toHaveAttribute('data-staff', '1'));
    expect(api.get).toHaveBeenCalledWith('/api/events/event-1/locations');
    expect(api.get).toHaveBeenCalledWith('/api/events/event-1/settings/checkpoints');
    expect(snapshot).toHaveBeenCalledWith(expect.objectContaining({ activeCount: 1, checkpoints: [{ ...checkpoint, attendanceSummary: null }] }));
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar checkpoints' }));
    expect(await screen.findByRole('button', { name: 'Ver Punto de prueba en mapa' })).toBeInTheDocument();
  });

  it('preserves embedded checkpoint navigation without the standalone header', async () => {
    mount({ embedded: true, navigatorMode: 'checkpoints' });
    expect(await screen.findByRole('button', { name: 'Ver Punto de prueba en mapa' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Mapa Operativo' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Checkpoints' })).toBeInTheDocument();
  });

  it('requests history through the existing contract when routes are enabled', async () => {
    mount();
    await waitFor(() => expect(screen.getByTestId('canvas')).toHaveAttribute('data-staff', '1'));
    fireEvent.click(screen.getByRole('button', { name: 'Rutas', exact: true }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/events/event-1/locations', {
      params: { history: 'true', hours: 4 },
    }));
  });

  it('shows an API error and retries the same location scope', async () => {
    api.get.mockRejectedValueOnce({ response: { data: { error: { message: 'Sin datos de ubicación' } } } });
    mount();
    expect(await screen.findByText('Sin datos de ubicación')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/i }));
    await waitFor(() => expect(screen.getByTestId('canvas')).toHaveAttribute('data-staff', '1'));
  });
});
