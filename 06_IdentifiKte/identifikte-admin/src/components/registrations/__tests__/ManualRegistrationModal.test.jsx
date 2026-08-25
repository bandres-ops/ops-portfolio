import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ManualRegistrationModal from '../ManualRegistrationModal';
import api from '../../../services/api';

vi.mock('../../../services/api', () => ({ default: { post: vi.fn() } }));

describe('ManualRegistrationModal', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the manual registration form and sends the supported payload', async () => {
    api.post.mockResolvedValue({ data: { data: { registration: { full_name: 'Ana Pérez', qr_image_url: '/qr.png' } } } });
    const onCreated = vi.fn();
    render(<ManualRegistrationModal eventId="event-1" isOpen onClose={vi.fn()} onCreated={onCreated} />);

    expect(screen.getByText('Registrar asistente')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Nombre completo/), { target: { value: 'Ana Pérez' } });
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: 'ana@example.com' } });
    fireEvent.change(screen.getByLabelText(/Importe/), { target: { value: '1500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear inscripción' }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/events/event-1/registrations/manual', expect.objectContaining({
      fullName: 'Ana Pérez', email: 'ana@example.com', classification: 'PAID_MANUAL', paymentMethod: 'cash', amount: 1500,
    })));
    expect(onCreated).toHaveBeenCalled();
    expect(screen.getByText('Asistente registrado')).toBeInTheDocument();
  });
});
