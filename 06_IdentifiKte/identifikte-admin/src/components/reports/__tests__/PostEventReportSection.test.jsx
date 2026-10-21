import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PostEventReportSection, { reportFinanceDetails, reportMetrics } from '../PostEventReportSection';
import api from '../../../services/api';

vi.mock('../../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

let workflowStatus = 'FAILED';
let deliveryRows = [];
const setApiResponses = () => {
  api.get.mockImplementation((url) => {
    if (url.endsWith('/readiness')) return Promise.resolve({ data: { data: { readiness: { status: workflowStatus === 'FAILED' ? 'READY' : 'WAITING_FOR_OPERATIONAL_SUMMARY' } } } });
    if (url.endsWith('/snapshots')) return Promise.resolve({ data: { data: { snapshots: [] } } });
    if (url.endsWith('/workflow')) return Promise.resolve({ data: { data: { workflow: workflowStatus ? { status: workflowStatus } : null } } });
    if (url.endsWith('/deliveries')) return Promise.resolve({ data: { data: { deliveries: deliveryRows } } });
    return Promise.reject(new Error(`Unexpected GET ${url}`));
  });
};

describe('PostEventReportSection lifecycle states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    workflowStatus = 'FAILED';
    deliveryRows = [];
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

describe('post-event delivery attempt history states', () => {
  const delivery = {
    id: 'delivery-1', eventId: 'event-1', status: 'SENT', recipientCount: 1,
    attemptCount: 1, attempts: [], recipients: [], attemptHistoryAvailable: true,
  };

  it('shows loading during a slow history request, then renders the real attempt', async () => {
    deliveryRows = [delivery];
    let resolveDetail;
    api.get.mockImplementation((url) => {
      if (url.endsWith('/deliveries/delivery-1')) return new Promise((resolve) => { resolveDetail = resolve; });
      if (url.endsWith('/readiness')) return Promise.resolve({ data: { data: { readiness: { status: 'READY' } } } });
      if (url.endsWith('/snapshots')) return Promise.resolve({ data: { data: { snapshots: [] } } });
      if (url.endsWith('/workflow')) return Promise.resolve({ data: { data: { workflow: { status: 'READY' } } } });
      if (url.endsWith('/deliveries')) return Promise.resolve({ data: { data: { deliveries: deliveryRows } } });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    render(<MemoryRouter><PostEventReportSection eventId="event-1" /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver historial' }));
    expect(screen.getByRole('status')).toHaveTextContent('Cargando historial…');
    expect(screen.queryByText(/no hay intentos registrados/i)).not.toBeInTheDocument();
    await act(async () => resolveDetail({ data: { data: { delivery: { ...delivery, attempts: [{ id: 'attempt-1', attemptNumber: 1, startedAt: '2026-10-20T12:00:00Z', status: 'SENT' }] } } } }));
    expect(await screen.findByText('Intento 1')).toBeInTheDocument();
    expect(screen.getAllByText('Enviado').length).toBeGreaterThan(0);
  });

  it('distinguishes a confirmed empty history from a failed query and allows retry', async () => {
    deliveryRows = [delivery];
    let detailRequests = 0;
    api.get.mockImplementation((url) => {
      if (url.endsWith('/deliveries/delivery-1')) {
        detailRequests += 1;
        if (detailRequests === 1) return Promise.reject(new Error('temporary error'));
        return Promise.resolve({ data: { data: { delivery: { ...delivery, attempts: [] } } } });
      }
      if (url.endsWith('/readiness')) return Promise.resolve({ data: { data: { readiness: { status: 'READY' } } } });
      if (url.endsWith('/snapshots')) return Promise.resolve({ data: { data: { snapshots: [] } } });
      if (url.endsWith('/workflow')) return Promise.resolve({ data: { data: { workflow: { status: 'READY' } } } });
      if (url.endsWith('/deliveries')) return Promise.resolve({ data: { data: { deliveries: deliveryRows } } });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    render(<MemoryRouter><PostEventReportSection eventId="event-1" /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver historial' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar el historial de entrega.');
    expect(screen.queryByText(/no hay intentos registrados/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No hay intentos registrados para esta entrega.')).toBeInTheDocument();
    expect(detailRequests).toBe(2);
  });

  it('explains an aggregated historical count when detailed attempts are unavailable', async () => {
    deliveryRows = [{ ...delivery, attemptHistoryAvailable: false, summaryAttemptCount: 1 }];
    api.get.mockImplementation((url) => {
      if (url.endsWith('/deliveries/delivery-1')) return Promise.resolve({ data: { data: { delivery: { ...deliveryRows[0], attempts: [] } } } });
      if (url.endsWith('/readiness')) return Promise.resolve({ data: { data: { readiness: { status: 'READY' } } } });
      if (url.endsWith('/snapshots')) return Promise.resolve({ data: { data: { snapshots: [] } } });
      if (url.endsWith('/workflow')) return Promise.resolve({ data: { data: { workflow: { status: 'READY' } } } });
      if (url.endsWith('/deliveries')) return Promise.resolve({ data: { data: { deliveries: deliveryRows } } });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    render(<MemoryRouter><PostEventReportSection eventId="event-1" /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver historial' }));
    expect(await screen.findByText(/El resumen histórico registra 1 intento/)).toBeInTheDocument();
    expect(screen.queryByText(/no hay intentos registrados/i)).not.toBeInTheDocument();
  });
});

describe('post-event report finance labels', () => {
  it('keeps each currency separate and explains a legitimate negative net result', () => {
    const metrics = reportMetrics({ report: { finance: { status: 'COMPLETE', currencies: [
      { currency: 'ARS', ticketSalesNetMinor: -2500 },
      { currency: 'USD', ticketSalesNetMinor: 10000 },
    ] } } });
    const sales = metrics.find((item) => item.label === 'Ventas netas del libro');
    expect(sales.value).toContain('ARS');
    expect(sales.value).toContain('USD');
    expect(sales.hint).toContain('devoluciones, cancelaciones o contracargos');
  });

  it('does not display a zero when report finance data is absent', () => {
    const sales = reportMetrics({ report: { finance: { status: 'PARTIAL', currencies: [{ currency: 'ARS', ticketSalesNetMinor: null }] } } })
      .find((item) => item.label === 'Neto del libro (parcial)');
    expect(sales.value).toContain('No informado');
    expect(sales.hint).toContain('Datos parciales');
    expect(sales.hint).toContain('no está conciliado');
  });

  it('keeps unknown financial amounts unknown instead of rendering them as zero', () => {
    const [currency] = reportFinanceDetails({ report: { finance: { currencies: [{ currency: 'ARS', ticketSalesNetMinor: null, platformFeesChargedMinor: null }] } } });
    expect(currency.rows.find(([label]) => label === 'Ventas netas registradas en el libro')[1]).toBeNull();
    expect(currency.rows.find(([label]) => label.includes('Neto estimado'))[1]).toBeNull();
  });

  it('keeps registration comparison details separate from ledger totals', () => {
    const [currency] = reportFinanceDetails({ report: { finance: { currencies: [{
      currency: 'ARS', ticketSalesGrossMinor: 10_000,
      registrationComparison: { status: 'DIFFERENT', ledgerSalesGrossMinor: 10_000, registrationSalesGrossMinor: 9_000, differencesMinor: { salesGross: 1_000 } },
    }] } } });
    expect(currency.rows.find(([label]) => label === 'Ventas brutas registradas en el libro')[1]).toBe(10_000);
    expect(currency.registrationComparison.registrationSalesGrossMinor).toBe(9_000);
    expect(currency.registrationComparison.differencesMinor.salesGross).toBe(1_000);
  });
});
