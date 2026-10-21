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

  it('opens from the shared mobile navigation event and closes with Escape', async () => {
    render(<MemoryRouter><OrganizationSupportWidget /></MemoryRouter>);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    window.dispatchEvent(new Event('identifikte:open-support'));

    expect(await screen.findByRole('dialog', { name: 'Soporte de IdentifiKte' })).toBeInTheDocument();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/organization/billing/cases'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps one desktop launcher clear of fixed bottom actions', () => {
    const { container } = render(<MemoryRouter><OrganizationSupportWidget /></MemoryRouter>);
    const launcher = screen.getByRole('button', { name: 'Abrir soporte de IdentifiKte' });
    const root = container.firstElementChild;

    expect(launcher).toHaveClass('lg:inline-flex');
    expect(launcher).toHaveClass('hidden');
    expect(root.className).toContain('5.5rem');
  });

  it('uses the sidebar access instead of a floating launcher on the operational map', async () => {
    render(<MemoryRouter initialEntries={['/event/event-1/operations/map']}><OrganizationSupportWidget /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Abrir soporte de IdentifiKte' })).not.toBeInTheDocument();
    act(() => window.dispatchEvent(new Event('identifikte:open-support')));
    expect(await screen.findByRole('dialog', { name: 'Soporte de IdentifiKte' })).toBeInTheDocument();
  });
});
