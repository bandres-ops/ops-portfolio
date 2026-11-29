import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EventReadinessPage from './EventReadinessPage';
import api from '../services/api';
vi.mock('../services/api', () => ({ default: { get: vi.fn() } }));
vi.mock('../components/layout/Sidebar', () => ({ Sidebar: () => null }));
const report = { event: { name: 'Evento de prueba' }, checkedAt: '2026-11-27T12:00:00Z', summary: { status: 'unverified' }, note: 'Solo lectura', dataSamples: [],
  sections: ['Pagos', 'Correos', 'Datos de participantes', 'Carnets', 'Preparación del equipo'].map((title, id) => ({ id, title, href: '/event/test', checks: [{ id, title: 'Control', status: 'unverified', count: null, detail: 'Sin evidencia' }] })) };
const mount = () => render(<MemoryRouter initialEntries={['/event/test/readiness']}><Routes><Route path="/event/:eventId/readiness" element={<EventReadinessPage />} /></Routes></MemoryRouter>);
describe('event readiness page', () => {
  beforeEach(() => vi.clearAllMocks());
  it('loads all five sections through a read-only request', async () => {
    api.get.mockResolvedValue({ data: { data: report } }); mount();
    await screen.findByText('Evento de prueba');
    for (const section of report.sections) expect(screen.getByRole('heading', { name: section.title })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/api/events/test/readiness', expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });
  it('removes the previous result after a failed refresh', async () => {
    api.get.mockResolvedValueOnce({ data: { data: report } }).mockRejectedValue(new Error('Network'));
    mount(); await screen.findByText('Evento de prueba');
    await act(async () => screen.getByRole('button', { name: 'Actualizar revisión' }).click());
    expect(await screen.findByRole('alert')).toHaveTextContent('sin verificar');
    expect(screen.queryByText('Evento de prueba')).not.toBeInTheDocument();
  });
  it('ignores a late response superseded by a focus refresh', async () => {
    let resolveOld; api.get.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; })).mockResolvedValue({ data: { data: { ...report, event: { name: 'Actual' } } } });
    mount(); await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
    await act(async () => window.dispatchEvent(new Event('focus')));
    await screen.findByText('Actual');
    await act(async () => resolveOld({ data: { data: report } }));
    expect(screen.queryByText('Evento de prueba')).not.toBeInTheDocument();
  });
});
