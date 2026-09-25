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
    const registrationFormSchema = {
      fields: [
        { key: 'full_name', label: 'Nombre completo', type: 'text', required: true, system: true },
        { key: 'email', label: 'Email', type: 'text', required: true, system: true },
        { key: 'phone', label: 'Teléfono', type: 'text', required: false, system: true },
        { key: 'document_number', label: 'Documento / DNI', type: 'text', required: true },
        { key: 'address', label: 'Dirección', type: 'text', required: true },
        { key: 'emergency_contact_name', label: 'Contacto de emergencia', type: 'text', required: false, system: true },
        { key: 'emergency_contact_phone', label: 'Teléfono de emergencia', type: 'text', required: false, system: true },
        { key: 'medical_allergies', label: 'Alergias', type: 'text', required: false, system: true },
        { key: 'medical_medication', label: 'Medicación', type: 'text', required: false, system: true },
        { key: 'medical_condition', label: 'Condición médica', type: 'text', required: false, system: true },
      ],
    };
    render(<ManualRegistrationModal eventId="event-1" registrationFormSchema={registrationFormSchema} isOpen onClose={vi.fn()} onCreated={onCreated} />);

    expect(screen.getByText('Registrar asistente')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Nombre completo/), { target: { value: 'Ana Pérez' } });
    fireEvent.change(screen.getByLabelText(/Correo electrónico/), { target: { value: 'ana@example.com' } });
    fireEvent.change(screen.getByLabelText(/Documento \/ DNI/), { target: { value: '12345678' } });
    fireEvent.change(screen.getByLabelText(/Importe/), { target: { value: '1500' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuar a datos adicionales/ }));
    fireEvent.change(screen.getByLabelText(/Dirección/), { target: { value: 'Calle 123' } });
    fireEvent.click(screen.getByRole('button', { name: /Crear inscripción/ }));

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/events/event-1/registrations/manual', expect.objectContaining({
      fullName: 'Ana Pérez', email: 'ana@example.com', classification: 'PAID_MANUAL', paymentMethod: 'cash', amount: 1500,
      additionalData: expect.objectContaining({ document_number: '12345678', address: 'Calle 123' }),
    })));
    expect(onCreated).toHaveBeenCalled();
    expect(screen.getByText('Asistente registrado')).toBeInTheDocument();
  });
});
