import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import OrganizationPaymentsCenter from './OrganizationPaymentsCenter';
import api from '../../services/api';

vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const registrationId = 'reg-internal-123';
const paymentFixture = {
  registration_id: registrationId,
  provider_payment_id: 'mp-technical-456',
  event_name: 'Encuentro de primavera',
  ticket_type: 'Entrada general',
  payment_status: 'paid',
  payment_provider: 'mercadopago',
  buyer_total: 10000,
  identifikte_fee_amount: 500,
  processor_fee: 300,
  currency: 'ARS',
  money_release_date: null,
  created_at: '2026-10-20T12:00:00.000Z',
};

const response = (url) => {
  if (url === '/api/organization/billing/payments') return { data: { data: { payments: [], pages: 1, total: 0 } } };
  if (url === '/api/organization/billing/financial-summary') return { data: { data: { currencies: [] } } };
  if (url === '/api/organization/billing/cases') return { data: { data: { cases: [] } } };
  if (url === '/api/organization/billing/mercadopago/status') return { data: { data: { isConnected: true } } };
  return { data: { data: {} } };
};

describe('OrganizationPaymentsCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation(async (url) => response(url));
  });

  it('shows only the human-readable online payment view and keeps internal ids out of the list', async () => {
    api.get.mockImplementation(async (url) => url === '/api/organization/billing/payments'
      ? { data: { data: { payments: [paymentFixture], pages: 1, total: 1 } } }
      : response(url));

    render(<OrganizationPaymentsCenter />);

    expect(await screen.findByText('Encuentro de primavera · Entrada general')).toBeTruthy();
    expect(screen.getByText('Pagos online')).toBeTruthy();
    expect(screen.getByText('Pagó el participante')).toBeTruthy();
    expect(screen.queryByText(registrationId)).toBeNull();
    expect(screen.queryByText('mp-technical-456')).toBeNull();
  });

  it('does not invent a release date or turn unknown fees into zero', async () => {
    api.get.mockImplementation(async (url) => url === '/api/organization/billing/payments'
      ? { data: { data: { payments: [{ ...paymentFixture, processor_fee: null, identifikte_fee_amount: null }], pages: 1, total: 1 } } }
      : response(url));

    render(<OrganizationPaymentsCenter />);
    expect(await screen.findByText(/Mercado Pago todavía no confirmó cuándo estará disponible el dinero/)).toBeTruthy();
    expect(screen.getAllByText('Todavía no informado').length).toBeGreaterThan(0);
    expect(screen.getByText(/Neto pendiente de conocer los cargos/)).toBeTruthy();
  });

  it('shows a provider-reported date without implying that payment approval means funds are available', async () => {
    api.get.mockImplementation(async (url) => url === '/api/organization/billing/payments'
      ? { data: { data: { payments: [{ ...paymentFixture, money_release_date: '2026-10-29T12:00:00.000Z' }], pages: 1, total: 1 } } }
      : response(url));

    render(<OrganizationPaymentsCenter />);
    expect(await screen.findByText(/Disponible según fecha informada/)).toBeTruthy();
    expect(screen.getByText('Pagado')).toBeTruthy();
    expect(screen.queryByText(/Dinero disponible/)).toBeNull();
  });

  it('shows Mercado Pago connection guidance while preserving historical online payments', async () => {
    api.get.mockImplementation(async (url) => {
      if (url === '/api/organization/billing/payments') return { data: { data: { payments: [paymentFixture], pages: 1, total: 1 } } };
      if (url === '/api/organization/billing/mercadopago/status') return { data: { data: { isConnected: false } } };
      return response(url);
    });

    render(<OrganizationPaymentsCenter />);
    expect(await screen.findByText(/Conectá Mercado Pago para recibir nuevos pagos online/)).toBeTruthy();
    expect(screen.getByText('Conectar mi cuenta de Mercado Pago')).toBeTruthy();
    expect(screen.getByText('Encuentro de primavera · Entrada general')).toBeTruthy();
  });

  it('reveals technical identifiers only after opening payment details and support information', async () => {
    api.get.mockImplementation(async (url) => url === '/api/organization/billing/payments'
      ? { data: { data: { payments: [paymentFixture], pages: 1, total: 1 } } }
      : response(url));

    render(<OrganizationPaymentsCenter />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle' }));
    expect(screen.getByRole('heading', { name: 'Información del pago' })).toBeTruthy();
    const supportDetails = screen.getByText('Información para soporte').closest('details');
    expect(supportDetails.open).toBe(false);
    fireEvent.click(screen.getByText('Información para soporte'));
    await waitFor(() => expect(screen.getByText(registrationId)).toBeTruthy());
    expect(screen.getByText('mp-technical-456')).toBeTruthy();
  });
});
