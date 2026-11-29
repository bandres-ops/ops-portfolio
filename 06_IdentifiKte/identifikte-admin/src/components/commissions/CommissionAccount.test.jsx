import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CommissionAccount from './CommissionAccount';
import api from '../../services/api';
vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
let account;
const initial = () => ({ organization: { id: 'org', name: 'Organización A' }, page: 1, hasMore: false,
  balances: [{ currency: 'ARS', recorded: 100, collectedProvider: 0, collectedManual: 0, due: 100, reported: 40, credit: 0 }],
  payments: [{ id: 'payment', amount: 40, currency: 'ARS', method: 'bank_transfer', reference: 'transfer-123',
    paid_at: '2026-11-01T12:00:00Z', status: 'reported', hasReceipt: true }],
});
beforeEach(() => {
  account = initial(); vi.clearAllMocks();
  api.get.mockImplementation(async url => ({ data: { data: url.endsWith('/history')
    ? [{ action: 'reported', occurred_at: '2026-11-01', metadata: {} }] : structuredClone(account) } }));
});

describe('manual commission payment interface', () => {
  it('confirms a partial payment only after explicit verification and refreshes the balance', async () => {
    api.post.mockImplementation(async () => {
      account.payments[0].status = 'confirmed'; account.balances[0].due = 60; account.balances[0].collectedManual = 40;
      return { data: { data: account.payments[0] } };
    });
    render(<CommissionAccount organizationId="org" superadmin />);
    fireEvent.click(await screen.findByRole('button', { name: 'Conciliar ingreso' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Confirmar operación' })).toBeDisabled();
    fireEvent.click(within(dialog).getByLabelText(/Verifiqué que IdentifiKte recibió/));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar operación' }));
    await screen.findByText('Conciliado', { exact: true });
    expect(api.post).toHaveBeenCalledWith('/api/superadmin/commission-payments/payment/confirm',
      { organizationId: 'org', reason: '', allowCredit: false });
    expect(screen.getByText(/60,00/)).toBeTruthy();
  });
  it('keeps the same idempotency key after an uncertain registration response', async () => {
    api.post.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ data: { data: { id: 'new' } } });
    render(<CommissionAccount organizationId="org" superadmin />);
    await screen.findByText('Organización A');
    fireEvent.change(screen.getByLabelText('Importe'), { target: { value: '20.50' } });
    fireEvent.change(screen.getByLabelText('Referencia bancaria o número de recibo'), { target: { value: 'ref-new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pago informado' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pago informado' }));
    await screen.findByText(/Pago registrado como informado/);
    expect(api.post.mock.calls[0][1].idempotencyKey).toBe(api.post.mock.calls[1][1].idempotencyKey);
    expect(api.post.mock.calls[1][1].amount).toBe('20.50');
  });
  it('does not expose mutation controls in the organization read-only account', async () => {
    render(<CommissionAccount organizationId="own" />);
    await screen.findByText('transfer-123', { exact: false });
    expect(screen.queryByRole('button', { name: 'Registrar pago informado' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Conciliar ingreso' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rechazar' })).toBeNull();
    expect(api.get.mock.calls[0][0]).toBe('/api/organization/commission-payments');
    expect(api.get.mock.calls[0][1].params.organizationId).toBeUndefined();
  });
  it('requires an attached receipt before enabling reconciliation', async () => {
    account.payments[0].hasReceipt = false;
    render(<CommissionAccount organizationId="org" superadmin />);
    expect(await screen.findByRole('button', { name: 'Conciliar ingreso' })).toBeDisabled();
    expect(screen.getByLabelText('Comprobante transfer-123')).toBeTruthy();
  });
  it('shows a credit-consent conflict inside the decision dialog', async () => {
    api.post.mockRejectedValue({ response: { data: { error: { message: 'El pago supera el saldo registrado.' } } } });
    render(<CommissionAccount organizationId="org" superadmin />);
    fireEvent.click(await screen.findByRole('button', { name: 'Conciliar ingreso' }));
    fireEvent.click(screen.getByLabelText(/Verifiqué que IdentifiKte recibió/));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar operación' }));
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent('supera el saldo'));
  });
  it('discards a late response after changing organization', async () => {
    let finish;
    api.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<CommissionAccount key="old" organizationId="old" superadmin />);
    view.rerender(<CommissionAccount key="new" organizationId="new" superadmin />);
    await screen.findByText('Organización A');
    await act(async () => finish({ data: { data: { ...initial(), organization: { name: 'Nombre anterior' } } } }));
    expect(screen.queryByText('Nombre anterior')).toBeNull();
  });
});
