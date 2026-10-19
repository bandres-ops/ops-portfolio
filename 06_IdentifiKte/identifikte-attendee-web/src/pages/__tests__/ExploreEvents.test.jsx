import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ExploreEvents from '../ExploreEvents';
import { getDiscoverableEvents } from '../../services/attendeeService';

vi.mock('../../services/attendeeService', () => ({ getDiscoverableEvents: vi.fn() }));

describe('ExploreEvents', () => {
  beforeEach(() => getDiscoverableEvents.mockReset());

  it('lists publicly published events without attendee authentication', async () => {
    getDiscoverableEvents.mockResolvedValue({ events: [{ id: 'event-1', name: 'Festival público', slug: 'festival-abc', publicUrl: 'https://admin.example.test/public/event/festival-abc', startDate: '2027-02-01T12:00:00Z', location: 'Luján', price: 0, organization: { name: 'Organización' } }], pagination: { page: 1, hasMore: false } });
    render(<MemoryRouter><ExploreEvents /></MemoryRouter>);
    expect(await screen.findByText('Festival público')).toBeInTheDocument();
    expect(screen.getByText('Organización')).toBeInTheDocument();
    expect(screen.getByText('Gratis')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver evento e inscribirme' })).toHaveAttribute('href', 'https://admin.example.test/public/event/festival-abc');
    await waitFor(() => expect(getDiscoverableEvents).toHaveBeenCalledWith({ page: 1, search: '' }));
  });

  it('keeps the discovery catalog distinct and empty when no events are published', async () => {
    getDiscoverableEvents.mockResolvedValue({ events: [], pagination: { page: 1, hasMore: false } });
    render(<MemoryRouter><ExploreEvents /></MemoryRouter>);
    expect(await screen.findByText('Todavía no hay eventos publicados')).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar eventos por nombre')).toBeInTheDocument();
  });
});
