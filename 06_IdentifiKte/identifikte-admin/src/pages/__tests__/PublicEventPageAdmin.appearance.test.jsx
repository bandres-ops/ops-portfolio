import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PublicEventPageAdmin from '../PublicEventPageAdmin';

const { apiState } = vi.hoisted(() => ({ apiState: { get: vi.fn(), patch: vi.fn(), registrationMode: 'basic', eventSettings: {} } }));

vi.mock('../../services/api', () => ({ default: { get: (...args) => apiState.get(...args), patch: (...args) => apiState.patch(...args), post: vi.fn() } }));
vi.mock('../../components/layout/Sidebar', () => ({ Sidebar: () => <aside /> }));
vi.mock('../../components/events/PublicEventLinkPanel', () => ({ default: () => <div /> }));
vi.mock('../../components/events/PublicRouteEditor', () => ({ default: () => <div /> }));
vi.mock('../PublicEventInfoPage', () => ({ PublicEventInfoContent: ({ page, branding }) => <div data-testid="public-preview" data-logo={branding.logo} data-primary={branding.theme.primary} data-price={page.event.price}>{page.event.name}</div> }));
vi.mock('../EventFormBuilderPage', () => ({ default: ({ onDirtyChange }) => <div><h2>Constructor avanzado existente</h2><button type="button" onClick={() => onDirtyChange(true)}>Editar campo</button></div> }));
vi.mock('../../components/forms/RegistrationField', () => ({ default: ({ field, disabled }) => <input aria-label={field.label} disabled={disabled} /> }));

describe('public event page appearance editor', () => {
  beforeEach(() => {
    apiState.registrationMode = 'basic';
    apiState.eventSettings = {};
    apiState.get.mockImplementation((url) => {
      if (url.endsWith('/public-page')) return Promise.resolve({ data: { data: { draft: { publicDescription: '', publicLocation: '', coverImage: '', schedule: [], points: [], contacts: [], announcements: [], route: null }, isPublished: false } } });
      if (url.endsWith('/settings')) return Promise.resolve({ data: { data: { event: { id: 'event-1', name: 'Encuentro', slug: 'encuentro', status: 'active', registration_mode: apiState.registrationMode, settings: { ...apiState.eventSettings, logo_url: 'https://cdn.example/logo.png', branding: { theme: { primary: '#123456', secondary: '#234567', accent: '#345678' } } } } } } });
      if (url === '/api/organization/branding') return Promise.resolve({ data: { data: { branding: { logo_url: 'https://cdn.example/org.png', brand_color: '#456789' } } } });
      if (url.endsWith('/form-schema')) return Promise.resolve({ data: { data: { registrationFormSchema: { sections: [{ fields: [{ key: 'full_name', label: 'Nombre completo', required: true }] }] } } } });
      throw new Error(`Unexpected GET ${url}`);
    });
    apiState.patch.mockResolvedValue({ data: { data: { settings: {} } } });
  });

  it('loads existing branding into the unified preview and saves changes in the same event settings', async () => {
    render(<MemoryRouter initialEntries={['/event/event-1/public-page']}><Routes><Route path="/event/:eventId/public-page" element={<PublicEventPageAdmin />} /></Routes></MemoryRouter>);
    expect(screen.queryByRole('region', { name: 'Vista previa completa de la página pública' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Vista previa' }));
    const preview = within(screen.getByRole('region', { name: 'Vista previa completa de la página pública' }));
    expect(await preview.findByTestId('public-preview')).toHaveAttribute('data-logo', 'https://cdn.example/logo.png');
    expect(preview.getByTestId('public-preview')).toHaveAttribute('data-primary', '#123456');

    fireEvent.click(screen.getByRole('button', { name: 'Información' }));
    fireEvent.click(screen.getByRole('button', { name: 'Editar diseño' }));
    fireEvent.change(screen.getByLabelText('Color Principal'), { target: { value: '#abcdef' } });
    fireEvent.click(screen.getByRole('button', { name: /guardar diseño/i }));
    await waitFor(() => expect(apiState.patch).toHaveBeenCalledWith('/api/events/event-1/settings', {
      settings: { branding: { theme: { primary: '#ABCDEF', secondary: '#234567', accent: '#345678' } } },
    }));
    expect(apiState.patch.mock.calls[0][1].settings).not.toHaveProperty('logo_url');
  });

  it('uses the same configured standalone price in the information editor and public preview', async () => {
    apiState.eventSettings = { price: 15000 };
    render(<MemoryRouter initialEntries={['/event/event-1/public-page']}><Routes><Route path="/event/:eventId/public-page" element={<PublicEventPageAdmin />} /></Routes></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Vista previa' }));
    expect(await screen.findByTestId('public-preview')).toHaveAttribute('data-price', '15000');
  });

  it.each([['quick', 'La inscripción se realiza con la compra de una entrada'], ['basic', 'El registro usa los datos básicos de IdentifiKte']])(
    'explains the existing %s registration mode without exposing the advanced builder',
    async (mode, label) => {
      apiState.registrationMode = mode;
      render(<MemoryRouter initialEntries={['/event/event-1/public-page']}><Routes><Route path="/event/:eventId/public-page" element={<PublicEventPageAdmin />} /></Routes></MemoryRouter>);
      fireEvent.click(await screen.findByRole('button', { name: 'Inscripción' }));
      expect(await screen.findByRole('heading', { name: label })).toBeInTheDocument();
      expect(screen.queryByText('Constructor avanzado existente')).not.toBeInTheDocument();
      if (mode === 'quick') expect(screen.getByRole('link', { name: 'Configurar entradas y precios' })).toHaveAttribute('href', '/event/event-1/settings?tab=tickets');
    },
  );

  it('keeps the existing custom builder mounted across tabs and marks unsaved edits', async () => {
    apiState.registrationMode = 'custom';
    render(<MemoryRouter initialEntries={['/event/event-1/public-page?tab=registration']}><Routes><Route path="/event/:eventId/public-page" element={<PublicEventPageAdmin />} /></Routes></MemoryRouter>);
    expect(await screen.findByText('Constructor avanzado existente')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Editar campo' }));
    expect(screen.getByLabelText('Cambios sin guardar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Información' }));
    fireEvent.click(screen.getByRole('button', { name: /^Inscripción/ }));
    expect(screen.getByText('Constructor avanzado existente')).toBeInTheDocument();
    expect(screen.getByLabelText('Cambios sin guardar')).toBeInTheDocument();
  });
});
