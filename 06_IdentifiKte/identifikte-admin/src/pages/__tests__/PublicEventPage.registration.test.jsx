import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PublicEventPage from '../PublicEventPage';

const { apiState } = vi.hoisted(() => ({ apiState: { response: null } }));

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
  startDate: '2026-10-20T12:00:00.000Z',
  endDate: '2026-10-21T12:00:00.000Z',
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

  it('closes an active event whose end date has elapsed even if availability is positive', () => {
    const { container } = renderEvent(eventFor({ endDate: '2020-01-01T00:00:00.000Z' }));
    expect(screen.getByRole('heading', { name: '¡Este evento ya finalizó!' })).toBeTruthy();
    expect(container.querySelector('form')).toBeNull();
  });
});
