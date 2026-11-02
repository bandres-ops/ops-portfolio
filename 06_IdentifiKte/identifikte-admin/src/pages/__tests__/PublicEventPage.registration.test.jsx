import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PublicEventPage from '../PublicEventPage';

const { apiState } = vi.hoisted(() => ({ apiState: { response: null, get: vi.fn() } }));

vi.mock('../../services/api', () => ({ default: { get: (...args) => apiState.get(...args) } }));

vi.mock('../../hooks/useApi', () => ({
  useApi: () => ({ data: apiState.response, loading: false, error: null, execute: vi.fn() }),
}));

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, useParams: () => ({ slug: 'fixture-event' }) };
});

const eventFor = (overrides = {}) => ({
  id: 'event-1',
  slug: 'fixture-event',
  name: 'Encuentro de prueba',
  description: 'Descripción pública del evento',
  startDate: '2030-10-20T12:00:00.000Z',
  endDate: '2030-10-21T12:00:00.000Z',
  status: 'active',
  registrationClosed: false,
  capacity: 50,
  availableSpots: 40,
  price: 0,
  settings: {},
  registrationFormSchema: { title: 'Inscripción', fields: [] },
  organization: { name: 'Organización de prueba', branding: { social_links: {} } },
  branding: { source: 'IDENTIFIKTE', organizationName: 'Organización de prueba', theme: {} },
  ...overrides,
});

const renderEvent = (event) => {
  apiState.response = { data: { data: { event, consumedOptions: {} } } };
  return render(<MemoryRouter><PublicEventPage /></MemoryRouter>);
};

describe('public registration page closure', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/public/event/fixture-event');
    apiState.get.mockRejectedValue(new Error('No public page in this fixture'));
  });

  it('shows the organization farewell instead of the registration form for a finished event with seats', () => {
    const { container } = renderEvent(eventFor({ status: 'finished', registrationClosed: true }));
    expect(screen.getByRole('heading', { name: '¡Este evento ya finalizó!' })).toBeTruthy();
    expect(screen.getAllByText('Organización de prueba')).toHaveLength(2);
    expect(screen.getByText('Evento finalizado')).toBeTruthy();
    expect(container.querySelector('form')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('shows the normal form for a future active event with available places', () => {
    const { container } = renderEvent(eventFor());
    expect(screen.queryByRole('heading', { name: '¡Este evento ya finalizó!' })).toBeNull();
    expect(container.querySelector('form')).toBeTruthy();
  });

  it('uses the quick purchase action while retaining the existing registration form flow', () => {
    const { container } = renderEvent(eventFor({ registrationMode: 'quick', ticketTypes: [{ id: 'general', name: 'General', price: 1000, quantity: 10, available: 8 }] }));
    expect(screen.getByRole('button', { name: /comprar entrada/i })).toBeTruthy();
    expect(container.querySelector('form')).toBeTruthy();
    expect(screen.getByText('Tipo de entrada')).toBeTruthy();
  });

  it('does not probe account existence or vary the public password field by email', async () => {
    renderEvent(eventFor({ registrationFormSchema: { fields: [
      { id: 'name', key: 'full_name', label: 'Nombre', type: 'text', required: true },
      { id: 'email', key: 'email', label: 'Email', type: 'text', required: true },
      { id: 'password', key: 'password', label: 'Contraseña', type: 'password', required: true },
    ] } }));

    fireEvent.change(screen.getByRole('textbox', { name: /Email/ }), { target: { value: 'known@example.test' } });
    expect(screen.queryByLabelText(/Contraseña/)).toBeNull();
    await waitFor(() => expect(apiState.get).toHaveBeenCalled());
    expect(apiState.get.mock.calls.some(([url]) => String(url).includes('/attendees/check-email'))).toBe(false);
  });

  it('closes an active event whose end date has elapsed even if availability is positive', () => {
    const { container } = renderEvent(eventFor({ endDate: '2020-01-01T00:00:00.000Z' }));
    expect(screen.getByRole('heading', { name: '¡Este evento ya finalizó!' })).toBeTruthy();
    expect(container.querySelector('form')).toBeNull();
  });

  it('shows a cancellation state without a registration form', () => {
    const { container } = renderEvent(eventFor({ status: 'cancelled', registrationClosed: true }));
    expect(screen.getByRole('heading', { name: 'Este evento fue cancelado' })).toBeTruthy();
    expect(container.querySelector('form')).toBeNull();
  });

  it('shows published event information on the canonical registration page', async () => {
    apiState.get.mockResolvedValue({ data: { data: {
      event: { name: 'Encuentro de prueba', organizationName: 'Organización de prueba', description: 'Descripción publicada', startDate: '2030-10-20T12:00:00.000Z', location: 'Plaza central' },
      schedule: [{ label: 'Acreditación', time: '08:00', description: 'Presentar DNI' }],
      route: null, points: [], contacts: [], announcements: [],
    } } });
    renderEvent(eventFor({ registrationMode: 'basic' }));
    expect(await screen.findByText('Horarios importantes')).toBeTruthy();
    expect(screen.getByText('Acreditación')).toBeTruthy();
    expect(screen.getByText('Descripción publicada')).toBeTruthy();
    expect(screen.getByRole('link', { name: /inscribirme/i })).toBeTruthy();
    await waitFor(() => expect(apiState.get).toHaveBeenCalledWith('/api/public/event-pages/fixture-event'));
  });
});
