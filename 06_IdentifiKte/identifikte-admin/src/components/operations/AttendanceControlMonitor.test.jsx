import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AttendanceControlMonitor } from './AttendanceControlMonitor';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), patch: vi.fn() } }));
vi.mock('../../services/socket', () => ({ createEventSocket: () => ({ connected: false, on: vi.fn(), off: vi.fn(), disconnect: vi.fn() }) }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'owner' } }) }));

describe('AttendanceControlMonitor unified points', () => {
  beforeEach(() => {
    api.get.mockReset().mockImplementation((url) => {
      if (url.endsWith('/attendance-controls')) return Promise.resolve({ data: { data: { items: [
        { id: 'control-1', name: 'Padrón entrada', position: 1, status: 'OPEN', expected: 200, present: 199, pending: 1 },
        { id: 'control-complete', name: 'Padrón finalizado', position: 3, status: 'OPEN', expected: 1, present: 1, pending: 0 },
        { id: 'control-legacy', name: 'Control histórico', position: 2, status: 'DRAFT', expected: 0, present: 0, pending: 0 },
      ] } } });
      if (url.endsWith('/settings/checkpoints')) return Promise.resolve({ data: { data: { checkpoints: [
        { id: 'geo-1', name: 'General Rodríguez', radius: 50, attendanceControlId: 'control-1' },
        { id: 'geo-2', name: 'Punto logístico', radius: 30 },
        { id: 'geo-3', name: 'Punto completo', radius: 20, attendanceControlId: 'control-complete' },
      ] } } });
      if (url.endsWith('/attendance-incidents')) return Promise.resolve({ data: { data: { items: [] } } });
      return Promise.resolve({ data: { data: { items: [] } } });
    });
  });

  it('combines explicit associations, preserves unattached legacy rosters, and links locations to the map', async () => {
    const { container } = render(<MemoryRouter><AttendanceControlMonitor eventId="event-1" /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Puntos de control' })).toBeInTheDocument();
    expect(await screen.findByText('199')).toBeInTheDocument();
    expect(screen.getByText(/En curso/)).toBeInTheDocument();
    expect(container.textContent).toContain('99%');
    expect(screen.getByText('General Rodríguez')).toBeInTheDocument();
    expect(screen.getByText('Punto logístico')).toBeInTheDocument();
    expect(screen.getByText('Punto completo')).toBeInTheDocument();
    expect(screen.getByText('Punto completo').closest('article')).toHaveTextContent('Completado');
    expect(screen.getByRole('button', { name: /control histórico/i })).toBeInTheDocument();
    expect(screen.getAllByText('General Rodríguez')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Ver en mapa' })[0]).toHaveAttribute('href', '/event/event-1/operations/map?panel=checkpoints&checkpoint=geo-1');
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/events/event-1/settings/checkpoints'));
  });
});
