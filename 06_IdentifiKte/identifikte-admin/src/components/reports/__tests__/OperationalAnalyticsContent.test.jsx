import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OperationalAnalyticsContent from '../OperationalAnalyticsContent';
import api from '../../../services/api';

vi.mock('../../../services/api', () => ({ default: { get: vi.fn() } }));

const summary = {
  state: 'PROVISIONAL',
  event: { id: 'event-1', name: 'Evento demo', status: 'ACTIVE' },
  window: { start: '2026-08-27T10:00:00Z', end: '2026-08-27T11:00:00Z' },
  staff: { availabilityRatio: 0.5, onlineSeconds: 1800, expectedSeconds: 3600, staffCountWithActivity: 1, staffCountExpected: 2, warnings: [] },
  gps: { gpsUptimeRatio: 0.75, gpsAvailableSeconds: 2700, gpsExpectedSeconds: 3600, warnings: [] },
  checkpoints: { completionRatio: 0, requiredReached: 0, requiredTotal: 2, warnings: [] },
  routes: { completionRatio: null, completed: 0, total: 0, warnings: [] },
  vehicles: { expectedCount: 0, warnings: [] },
  incidents: { total: 0, unresolved: 0, averageResolutionSeconds: null, warnings: [] },
};

describe('OperationalAnalyticsContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { data: { mode: 'LIVE', live: summary } } });
  });

  it('renders backend metrics and distinguishes a measured zero from N/A', async () => {
    render(<MemoryRouter><OperationalAnalyticsContent eventId="event-1" /></MemoryRouter>);
    expect(await screen.findByText('Analítica operacional')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getAllByText('N/A').length).toBeGreaterThan(0);
    expect(api.get).toHaveBeenCalledWith('/api/events/event-1/operational-summary');
  });

  it('loads only the selected detail tab on demand', async () => {
    render(<MemoryRouter><OperationalAnalyticsContent eventId="event-1" /></MemoryRouter>);
    await screen.findByText('Analítica operacional');
    api.get.mockResolvedValueOnce({ data: { data: { summary: { warnings: [] }, staff: { items: [{ staffId: 'staff-1', displayName: 'Ana', availabilityRatio: 1, onlineSeconds: 60, expectedSeconds: 60, onlineSessions: 1 }], hasMore: false, limit: 50, offset: 0, total: 1 } } } });
    fireEvent.click(screen.getByRole('button', { name: 'Staff' }));
    await waitFor(() => expect(api.get).toHaveBeenLastCalledWith('/api/events/event-1/operational-analytics/staff', { params: { limit: 50, offset: 0 } }));
    expect(await screen.findByText('Ana')).toBeInTheDocument();
  });

  it('does not invent KPI values while the event is upcoming', async () => {
    api.get.mockResolvedValue({ data: { data: { mode: 'LIVE', live: { state: 'UPCOMING', event: { name: 'Próximo evento' }, message: 'Disponible al comenzar.' } } } });
    render(<MemoryRouter><OperationalAnalyticsContent eventId="event-1" /></MemoryRouter>);
    expect(await screen.findByText('El evento todavía no comenzó')).toBeInTheDocument();
    expect(screen.queryByText('Disponibilidad staff')).not.toBeInTheDocument();
  });

  it('renders the backend error contract instead of replacing it with a generic message', async () => {
    api.get.mockRejectedValueOnce({ response: { status: 500, data: { error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' } } } });
    render(<MemoryRouter><OperationalAnalyticsContent eventId="event-1" /></MemoryRouter>);
    expect(await screen.findByText('Error interno del servidor')).toBeInTheDocument();
    expect(screen.queryByText('No pudimos cargar la analítica operacional.')).not.toBeInTheDocument();
  });
});
