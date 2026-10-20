import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import OrganizationPaymentsCenter from './OrganizationPaymentsCenter';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn() } }));

describe('OrganizationPaymentsCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { data: { payments: [], pages: 1 } } });
  });

  it('shows provider-reported release dates and distinguishes approved payments from availability', async () => {
    api.get.mockResolvedValue({ data: { data: { payments: [{ registration_id: 'r1', event_name: 'Encuentro', ticket_type: 'General', payment_status: 'paid', buyer_total: 10000, currency: 'ARS', money_release_date: '2026-10-20T12:00:00.000Z', processor_fee: null }], pages: 1 } } });
    render(<OrganizationPaymentsCenter />);
    expect(await screen.findByText(/Pago aprobado y dinero disponible son estados distintos/)).toBeTruthy();
    expect(screen.getByText(/Fecha prevista informada por Mercado Pago/)).toBeTruthy();
    expect(screen.getByText(/Cargo MP confirmado: No informado/)).toBeTruthy();
  });

  it('does not invent a release date when Mercado Pago did not report one', async () => {
    api.get.mockResolvedValue({ data: { data: { payments: [{ registration_id: 'r2', event_name: 'Encuentro', payment_status: 'paid', buyer_total: 10000, currency: 'ARS', money_release_date: null }], pages: 1 } } });
    render(<OrganizationPaymentsCenter />);
    await waitFor(() => expect(screen.getByText(/Fecha de disponibilidad no confirmada por Mercado Pago/)).toBeTruthy());
  });

  it('explains when saved payments are shown before reconciliation tables are available', async () => {
    api.get.mockImplementation((url) => url === '/api/organization/billing/payments'
      ? Promise.resolve({ data: { data: { payments: [{ registration_id: 'r3', event_name: 'Evento', payment_status: 'paid', buyer_total: 10000, currency: 'ARS' }], pages: 1, reconciliationAvailable: false } } })
      : Promise.resolve({ data: { data: { currencies: [] } } }));
    render(<OrganizationPaymentsCenter />);
    expect(await screen.findByText(/La verificación detallada de Mercado Pago no está disponible todavía/)).toBeTruthy();
    expect(screen.getByText(/Aún no verificado/)).toBeTruthy();
  });
});
