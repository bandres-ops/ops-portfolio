import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CreateEventModal from './CreateEventModal';
import api from '../../services/api';

const { mockNavigate, mockSuccess, mockError, mockReloadUser } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
  mockSuccess: vi.fn(),
  mockError: vi.fn(),
  mockReloadUser: vi.fn(),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return { ...actual, useNavigate: () => mockNavigate };
});
vi.mock('../../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { accessScope: 'admin' }, reloadUser: mockReloadUser }),
}));
vi.mock('../../context/ToastContext', () => ({
  useToast: () => ({ success: mockSuccess, error: mockError }),
}));
vi.mock('../../context/OnboardingContext', () => ({ useOnboarding: () => ({ isActive: false, currentStep: 0 }) }));

const fillBasicInformation = () => {
  fireEvent.change(document.getElementById('event-name'), { target: { value: 'Encuentro 2027' } });
  const dates = screen.getAllByPlaceholderText('DD/MM/YYYY');
  fireEvent.change(dates[0], { target: { value: '20102027' } });
  fireEvent.change(dates[1], { target: { value: '21102027' } });
  fireEvent.change(screen.getByPlaceholderText('Dirección, ciudad o lugar del evento'), { target: { value: 'Buenos Aires' } });
};

describe('CreateEventModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { data: { feePercent: 8, planCode: 'standard' } } });
    api.post.mockResolvedValue({ data: { data: { event: { id: 'event-1', slug: 'encuentro-2027', status: 'draft', registration_mode: 'quick' } } } });
  });
  afterEach(() => vi.restoreAllMocks());

  it('requires all three steps before creating and then opens the event link panel', async () => {
    const onClose = vi.fn();
    render(<MemoryRouter><CreateEventModal open onClose={onClose} /></MemoryRouter>);

    expect(screen.getByLabelText('Paso 1 de 3')).toBeTruthy();
    expect(document.getElementById('event-name')).toBeTruthy();
    expect(screen.queryByText('Modo de inscripción')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Continuar a entradas/ }));
    expect(screen.getByText('El nombre es obligatorio.')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();

    fillBasicInformation();
    fireEvent.click(screen.getByRole('button', { name: /Continuar a entradas/ }));
    expect(screen.getByLabelText('Paso 2 de 3')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Compra rápida/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Continuar a publicación/ }));
    expect(screen.getByText('La capacidad es obligatoria.')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Capacidad total del evento'), { target: { value: '500' } });
    fireEvent.change(screen.getByLabelText('Precio de entrada 1'), { target: { value: '33000' } });
    fireEvent.click(screen.getByRole('radio', { name: /Compra rápida/ }));
    fireEvent.click(screen.getByRole('button', { name: /Continuar a publicación/ }));

    expect(screen.getByLabelText('Paso 3 de 3')).toBeTruthy();
    expect(screen.getByText(/Borrador · requiere aprobación/)).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Crear evento y ver enlace/ }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/event/event-1', expect.objectContaining({
      state: expect.objectContaining({ eventCreated: true }),
    })));
    expect(api.post).toHaveBeenCalledWith('/api/superadmin/events', expect.objectContaining({
      name: 'Encuentro 2027',
      registration_mode: 'quick',
      status: 'draft',
      settings: { pricing_estimate_method: 'manual_transfer', capacity: 500, price: 33000, ticket_pricing_mode: 'final_price', ticket_types: [{ id: 'ticket-general', name: 'General', description: '', quantity: '500', price: '33000', pricing_mode: 'final_price', active: true }] },
    }));
    expect(api.get).toHaveBeenCalledWith('/api/organization/billing/pricing-context', { params: {} });
    expect(api.patch).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the dialog above the sidebar and labels empty or zero prices clearly', () => {
    render(<MemoryRouter><CreateEventModal open onClose={vi.fn()} /></MemoryRouter>);
    const dialog = screen.getByRole('dialog', { name: 'Crear evento' });
    expect(dialog.className).toContain('z-[91]');
    expect(dialog.parentElement.className).toContain('z-[90]');
    expect(within(dialog).getByText('A confirmar')).toBeInTheDocument();
    fillBasicInformation();
    fireEvent.click(screen.getByRole('button', { name: /Continuar a entradas/ }));
    fireEvent.change(screen.getByLabelText('Precio de entrada 1'), { target: { value: '0' } });
    expect(within(dialog).getByText('Gratis')).toBeInTheDocument();
  });
});
