import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import RegistrationDetailsModal from '../RegistrationDetailsModal';

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({ user: { accessScope: 'admin', permissions: [] } }),
}));

vi.mock('../../../services/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { data: [] } }),
    post: vi.fn().mockResolvedValue({ data: { data: { medical: {} } } }),
  },
}));

describe('RegistrationDetailsModal', () => {
  it('can transition from closed to open without changing hook order', () => {
    const registration = {
      id: 'registration-1',
      full_name: 'Ana Pérez',
      email: 'ana@example.com',
      payment_status: 'paid',
      created_at: '2026-08-27T12:00:00.000Z',
      additional_data: {},
    };
    const event = { id: 'event-1', registration_form_schema: { sections: [] } };
    const view = render(
      <RegistrationDetailsModal registration={registration} event={event} isOpen={false} onClose={vi.fn()} />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(() => view.rerender(
      <RegistrationDetailsModal registration={registration} event={event} isOpen onClose={vi.fn()} />,
    )).not.toThrow();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows the explicit document projection without requiring additional_data', () => {
    render(
      <RegistrationDetailsModal
        registration={{
          id: 'registration-1',
          full_name: 'Ana Pérez',
          email: 'ana@example.com',
          payment_status: 'paid',
          payment_provider: 'mercadopago',
          provider_payment_id: 'payment-1',
          document_number: '12345678',
          created_at: '2026-08-27T12:00:00.000Z',
        }}
        event={{ id: 'event-1', registration_form_schema: { sections: [] } }}
        isOpen
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Documento / DNI')).toBeInTheDocument();
    expect(screen.getByText('12345678')).toBeInTheDocument();
    expect(screen.getByText('Mercado Pago')).toBeInTheDocument();
  });
});
