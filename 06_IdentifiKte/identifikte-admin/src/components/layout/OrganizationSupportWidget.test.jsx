import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../services/api';
import OrganizationSupportWidget from './OrganizationSupportWidget';

vi.mock('../../services/api', () => ({
  default: { get: vi.fn().mockResolvedValue({ data: { data: { cases: [] } } }), post: vi.fn() },
}));

describe('OrganizationSupportWidget responsive access', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockResolvedValue({ data: { data: { cases: [] } } });
  });

  it('has no fixed launcher and opens from navigation with focus management and Escape close', async () => {
    render(<MemoryRouter><button type="button" onClick={(event) => window.dispatchEvent(new CustomEvent('identifikte:open-support', { detail: { opener: event.currentTarget } }))}>Abrir soporte de IdentifiKte</button><OrganizationSupportWidget /></MemoryRouter>);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const opener = screen.getByRole('button', { name: 'Abrir soporte de IdentifiKte' });
    fireEvent.click(opener);

    expect(await screen.findByRole('dialog', { name: 'Soporte de IdentifiKte' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cerrar soporte' })).toHaveFocus();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/organization/billing/cases'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('does not render a floating support launcher', () => {
    const { container } = render(<MemoryRouter><OrganizationSupportWidget /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Abrir soporte de IdentifiKte' })).not.toBeInTheDocument();
    expect(container.querySelector('.fixed')).not.toBeInTheDocument();
  });

  it('opens from contextual navigation on the operational map too', async () => {
    render(<MemoryRouter initialEntries={['/event/event-1/operations/map']}><OrganizationSupportWidget /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Abrir soporte de IdentifiKte' })).not.toBeInTheDocument();
    act(() => window.dispatchEvent(new Event('identifikte:open-support')));
    expect(await screen.findByRole('dialog', { name: 'Soporte de IdentifiKte' })).toBeInTheDocument();
  });

  it('keeps the organizer guide distinct within support and lets its X close only the guide', async () => {
    render(<MemoryRouter><button type="button" onClick={(event) => window.dispatchEvent(new CustomEvent('identifikte:open-support', { detail: { opener: event.currentTarget } }))}>Abrir soporte de IdentifiKte</button><OrganizationSupportWidget /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir soporte de IdentifiKte' }));
    const supportDialog = await screen.findByRole('dialog', { name: 'Soporte de IdentifiKte' });
    fireEvent.click(screen.getByRole('button', { name: 'Guía para organizar tu evento' }));

    expect(await screen.findByRole('dialog', { name: 'Guía para organizar tu evento' })).toBeInTheDocument();
    expect(supportDialog.closest('[inert]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar guía para organizar tu evento' }));

    expect(screen.queryByRole('dialog', { name: 'Guía para organizar tu evento' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Soporte de IdentifiKte' })).toBeInTheDocument();
  });

  it('does not close the support drawer when Escape dismisses the guide', async () => {
    render(<MemoryRouter><button type="button" onClick={(event) => window.dispatchEvent(new CustomEvent('identifikte:open-support', { detail: { opener: event.currentTarget } }))}>Abrir soporte de IdentifiKte</button><OrganizationSupportWidget /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir soporte de IdentifiKte' }));
    await screen.findByRole('dialog', { name: 'Soporte de IdentifiKte' });
    fireEvent.click(screen.getByRole('button', { name: 'Guía para organizar tu evento' }));
    await screen.findByRole('dialog', { name: 'Guía para organizar tu evento' });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Guía para organizar tu evento' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Soporte de IdentifiKte' })).toBeInTheDocument();
  });
});
