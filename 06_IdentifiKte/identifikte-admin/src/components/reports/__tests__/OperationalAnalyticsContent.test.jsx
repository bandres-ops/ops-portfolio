import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OperationalAnalyticsContent from '../OperationalAnalyticsContent';
import api from '../../../services/api';

vi.mock('../../../services/api', () => ({ default: { get: vi.fn() } }));

const summary = {
  state: 'PROVISIONAL',
  event: { id: 'event-1', name: 'Evento demo', status: 'ACTIVE' },
  staff: { staffCountExpected: 2 },
  checkpoints: { requiredTotal: 2 },
  routes: { total: 1 },
  incidents: { unresolved: 0 },
};

describe('OperationalAnalyticsContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation((url) => {
      if (url.endsWith('/operational-summary')) return Promise.resolve({ data: { data: { mode: 'LIVE', live: summary } } });
      if (url.endsWith('/operations/overview')) return Promise.resolve({ data: { data: { event: summary.event, staff: { total: 2 }, checkpoints: { total: 2 }, incidents: { open: 0, in_progress: 0, recent: [] } } } });
      if (url.endsWith('/operations/routes')) return Promise.resolve({ data: { data: { items: [{ id: 'route-1', status: 'ACTIVE' }] } } });
      if (url.endsWith('/operations/vehicles')) return Promise.resolve({ data: { data: { items: [{ id: 'vehicle-1' }] } } });
      return Promise.reject(new Error(`Unexpected request ${url}`));
    });
  });

  it('renders the unified operational report from real operational endpoints', async () => {
    render(<MemoryRouter><OperationalAnalyticsContent eventId="event-1" /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Reporte del evento' })).toBeInTheDocument();
    expect(screen.getByText('Staff asignado')).toBeInTheDocument();
    expect(screen.getAllByText('2').length).toBeGreaterThan(0);
    expect(screen.getByText('Detalle operativo')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/api/events/event-1/operational-summary');
    expect(api.get).toHaveBeenCalledWith('/api/events/event-1/operations/overview');
  });

  it('uses the report navigation callback instead of a second operational tab bar', async () => {
    const onReportTabChange = vi.fn();
    render(<MemoryRouter><OperationalAnalyticsContent eventId="event-1" onReportTabChange={onReportTabChange} /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Reporte del evento' });
    fireEvent.click(screen.getByRole('button', { name: 'Finanzas' }));
    expect(onReportTabChange).toHaveBeenCalledWith('sales');
    expect(screen.queryByRole('button', { name: 'Checkpoints' })).not.toBeInTheDocument();
  });

  it('keeps the preparation view useful before the event begins', async () => {
    api.get.mockImplementation((url) => {
      if (url.endsWith('/operational-summary')) return Promise.resolve({ data: { data: { mode: 'LIVE', live: { state: 'UPCOMING', event: { name: 'Próximo evento' } } } } });
      if (url.endsWith('/operations/overview')) return Promise.resolve({ data: { data: { event: { name: 'Próximo evento' }, staff: { total: 1 }, checkpoints: { total: 0 }, incidents: { open: 0, in_progress: 0, recent: [] } } } });
      return Promise.resolve({ data: { data: { items: [] } } });
    });
    render(<MemoryRouter><OperationalAnalyticsContent eventId="event-1" /></MemoryRouter>);
    expect(await screen.findByText('Preparación operativa')).toBeInTheDocument();
    expect(screen.getByText('El evento comienza el fecha a confirmar · la operación estará disponible al iniciar.')).toBeInTheDocument();
    expect(screen.getAllByText('Pendiente de configuración')).toHaveLength(2);
  });

  it('renders the backend error contract', async () => {
    api.get.mockRejectedValue({ response: { status: 500, data: { error: { message: 'Error interno del servidor' } } } });
    render(<MemoryRouter><OperationalAnalyticsContent eventId="event-1" /></MemoryRouter>);
    expect(await screen.findByText('Error interno del servidor')).toBeInTheDocument();
  });
});
