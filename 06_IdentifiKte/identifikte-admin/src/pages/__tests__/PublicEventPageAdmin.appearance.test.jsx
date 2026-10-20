import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PublicEventPageAdmin from '../PublicEventPageAdmin';

const { apiState } = vi.hoisted(() => ({ apiState: { get: vi.fn(), patch: vi.fn(), registrationMode: 'basic' } }));

vi.mock('../../services/api', () => ({ default: { get: (...args) => apiState.get(...args), patch: (...args) => apiState.patch(...args), post: vi.fn() } }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));
vi.mock('../../components/events/PublicEventLinkPanel', () => ({ default: () => <div /> }));
vi.mock('../../components/events/PublicRouteEditor', () => ({ default: () => <div /> }));
vi.mock('../PublicEventInfoPage', () => ({ PublicEventInfoContent: ({ page, branding }) => <div data-testid="public-preview" data-logo={branding.logo} data-primary={branding.theme.primary}>{page.event.name}</div> }));

describe('public event page appearance editor', () => {
  beforeEach(() => {
    apiState.registrationMode = 'basic';
    apiState.get.mockImplementation((url) => {
      if (url.endsWith('/public-page')) return Promise.resolve({ data: { data: { draft: { publicDescription: '', publicLocation: '', coverImage: '', schedule: [], points: [], contacts: [], announcements: [], route: null }, isPublished: false } } });
      if (url.endsWith('/settings')) return Promise.resolve({ data: { data: { event: { id: 'event-1', name: 'Encuentro', slug: 'encuentro', status: 'active', registration_mode: apiState.registrationMode, settings: { logo_url: 'https://cdn.example/logo.png', branding: { theme: { primary: '#123456', secondary: '#234567', accent: '#345678' } } } } } } });
      if (url === '/api/organization/branding') return Promise.resolve({ data: { data: { branding: { logo_url: 'https://cdn.example/org.png', brand_color: '#456789' } } } });
      if (url.endsWith('/form-schema')) return Promise.resolve({ data: { data: { registrationFormSchema: { sections: [{ fields: [{ key: 'full_name', label: 'Nombre completo', required: true }] }] } } } });
      throw new Error(`Unexpected GET ${url}`);
    });
    apiState.patch.mockResolvedValue({ data: { data: { settings: {} } } });
  });

  it('loads existing branding into the integrated draft preview and saves changes in the same event settings', async () => {
    render(<MemoryRouter initialEntries={['/event/event-1/public-page']}><Routes><Route path="/event/:eventId/public-page" element={<PublicEventPageAdmin />} /></Routes></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /^vista previa$/i }));
    const preview = within(screen.getByRole('dialog'));
    expect(await preview.findByTestId('public-preview')).toHaveAttribute('data-logo', 'https://cdn.example/logo.png');
    expect(preview.getByTestId('public-preview')).toHaveAttribute('data-primary', '#123456');

    fireEvent.change(screen.getByLabelText('Color Principal'), { target: { value: '#abcdef' } });
    fireEvent.click(screen.getByRole('button', { name: /guardar diseño/i }));
    await waitFor(() => expect(apiState.patch).toHaveBeenCalledWith('/api/events/event-1/settings', {
      settings: { branding: { theme: { primary: '#ABCDEF', secondary: '#234567', accent: '#345678' } } },
    }));
    expect(apiState.patch.mock.calls[0][1].settings).not.toHaveProperty('logo_url');
  });

  it.each([['quick', 'Compra rápida'], ['custom', 'Formulario personalizado']])(
    'previews the existing %s registration mode without enabling submission',
    async (mode, label) => {
      apiState.registrationMode = mode;
      render(<MemoryRouter initialEntries={['/event/event-1/public-page']}><Routes><Route path="/event/:eventId/public-page" element={<PublicEventPageAdmin />} /></Routes></MemoryRouter>);
      fireEvent.click(await screen.findByRole('button', { name: /^vista previa$/i }));
      const preview = within(screen.getByRole('dialog'));
      expect(await preview.findByText(label)).toBeInTheDocument();
      if (mode === 'custom') expect(preview.getByLabelText('Nombre completo')).toBeDisabled();
      expect(preview.getByText('La vista previa no envía formularios ni inicia pagos.')).toBeInTheDocument();
    },
  );
});
