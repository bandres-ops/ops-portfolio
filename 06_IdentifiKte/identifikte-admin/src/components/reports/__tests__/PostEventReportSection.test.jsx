import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PostEventReportSection, { reportMetrics } from '../PostEventReportSection';
import api from '../../../services/api';

vi.mock('../../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

let workflowStatus = 'FAILED';
const setApiResponses = () => {
  api.get.mockImplementation((url) => {
    if (url.endsWith('/readiness')) return Promise.resolve({ data: { data: { readiness: { status: workflowStatus === 'FAILED' ? 'READY' : 'WAITING_FOR_OPERATIONAL_SUMMARY' } } } });
    if (url.endsWith('/snapshots')) return Promise.resolve({ data: { data: { snapshots: [] } } });
    if (url.endsWith('/workflow')) return Promise.resolve({ data: { data: { workflow: workflowStatus ? { status: workflowStatus } : null } } });
    if (url.endsWith('/deliveries')) return Promise.resolve({ data: { data: { deliveries: [] } } });
    return Promise.reject(new Error(`Unexpected GET ${url}`));
  });
};

describe('PostEventReportSection lifecycle states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    workflowStatus = 'FAILED';
    setApiResponses();
  });

  afterEach(() => vi.useRealTimers());

  it('offers an authorized workflow retry action after failure', async () => {
    api.post.mockImplementation(async (url) => {
      expect(url).toBe('/api/events/event-1/post-event-report/workflow/retry');
      workflowStatus = 'WAITING_FOR_OPERATIONAL_SUMMARY';
      return { data: { success: true } };
    });
    render(<MemoryRouter><PostEventReportSection eventId="event-1" /></MemoryRouter>);
    expect(await screen.findByText('No se pudo generar el informe')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar generación' }));
    expect(await screen.findByText('Consolidando operación')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledOnce();
  });

  it('regenerates the report on request and polls an active workflow every 30 seconds', async () => {
    workflowStatus = 'WAITING_FOR_OPERATIONAL_SUMMARY';
    api.post.mockResolvedValue({ data: { success: true } });
    vi.useFakeTimers();
    render(<MemoryRouter><PostEventReportSection eventId="event-1" /></MemoryRouter>);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(4);
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar informe' }));
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(api.get).toHaveBeenCalledTimes(8);
    expect(api.post).toHaveBeenCalledWith('/api/events/event-1/post-event-report/snapshots', { force: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(api.get).toHaveBeenCalledTimes(12);
  });
});

describe('post-event report finance labels', () => {
  it('keeps each currency separate and explains a legitimate negative net result', () => {
    const metrics = reportMetrics({ report: { finance: { status: 'COMPLETE', currencies: [
      { currency: 'ARS', ticketSalesNetMinor: -2500 },
      { currency: 'USD', ticketSalesNetMinor: 10000 },
    ] } } });
    const sales = metrics.find((item) => item.label === 'Ventas netas');
    expect(sales.value).toContain('ARS');
    expect(sales.value).toContain('USD');
    expect(sales.hint).toContain('devoluciones, cancelaciones o contracargos');
  });

  it('does not display a zero when report finance data is absent', () => {
    const sales = reportMetrics({ report: { finance: { status: 'PARTIAL', currencies: [{ currency: 'ARS', ticketSalesNetMinor: null }] } } })
      .find((item) => item.label === 'Ventas netas');
    expect(sales.value).toContain('No informado');
    expect(sales.hint).toBe('Datos parciales');
  });
});
