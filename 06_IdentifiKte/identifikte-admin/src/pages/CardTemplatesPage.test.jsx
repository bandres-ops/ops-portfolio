import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CardTemplatesPage from './CardTemplatesPage';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { organizationName: 'Organización de prueba' } }) }));
vi.mock('../components/layout/Sidebar', () => ({ Sidebar: () => <nav aria-label="Navegación" /> }));
vi.mock('../features/cards/CardLayoutRenderer', () => ({ default: ({ onPointerDown }) => <div data-testid="card-preview-element" onPointerDown={(event) => { event.currentTarget.setPointerCapture = () => {}; onPointerDown?.(event, { id: 'logo-test', x_mm: 7, y_mm: 7, width_mm: 16, height_mm: 16 }); }} /> }));

const renderPage = () => render(<MemoryRouter><CardTemplatesPage /></MemoryRouter>);

describe('CardTemplatesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation(async (url) => url.endsWith('/branding')
      ? { data: { data: { branding: null } } }
      : { data: { data: { templates: [] } } });
  });

  it('shows the safe API error returned when creating a template', async () => {
    api.post.mockRejectedValue({ response: { data: { success: false, error: { code: 'CARD_TEMPLATE_LIMIT', message: 'Tu plan alcanzó el límite de plantillas.' } } } });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Crear plantilla/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Usar diseño oscuro' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Tu plan alcanzó el límite de plantillas.');
  });

  it('creates a basic draft and opens its editor when the API succeeds', async () => {
    const template = { id: 'template-1', name: 'Carnet 1', status: 'DRAFT', draft_layout: { width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3, front: { background: { color: '#ffffff' }, elements: [] }, back: null }, versions: [] };
    api.post.mockResolvedValue({ data: { data: { id: template.id } } });
    api.get.mockImplementation(async (url) => {
      if (url.endsWith('/branding')) return { data: { data: { branding: null } } };
      if (url.endsWith('/card-templates/template-1')) return { data: { data: template } };
      const listCalls = api.get.mock.calls.filter(([calledUrl]) => calledUrl === '/api/organization/card-templates').length;
      return { data: { data: { templates: listCalls > 1 ? [template] : [] } } };
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Crear plantilla/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Usar diseño oscuro' }));

    expect(await screen.findByText('Fondo del frente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Logo de la organización/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Logo de la organización · Logo circular' }));
    expect(screen.getByLabelText('Color del marco del logo')).toBeInTheDocument();
    expect(screen.getByLabelText(/Grosor del marco/)).toHaveValue('0.8');
    expect(api.post).toHaveBeenCalledWith('/api/organization/card-templates', expect.objectContaining({ name: 'Noche esmeralda', layout: expect.objectContaining({ width_mm: 85.6 }) }));
  });

  it('finishes dragging the organization logo without reading a cleared gesture ref', async () => {
    const template = { id: 'template-1', name: 'Carnet 1', status: 'DRAFT', draft_layout: { width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3, front: { background: { color: '#ffffff' }, elements: [] }, back: null }, versions: [] };
    api.post.mockResolvedValue({ data: { data: { id: template.id } } });
    api.get.mockImplementation(async (url) => {
      if (url.endsWith('/branding')) return { data: { data: { branding: null } } };
      if (url.endsWith('/card-templates/template-1')) return { data: { data: template } };
      const listCalls = api.get.mock.calls.filter(([calledUrl]) => calledUrl === '/api/organization/card-templates').length;
      return { data: { data: { templates: listCalls > 1 ? [template] : [] } } };
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Crear plantilla/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Usar diseño oscuro' }));
    fireEvent.click(await screen.findByRole('button', { name: /Logo de la organización/ }));
    const logoElement = screen.getByTestId('card-preview-element');

    expect(() => {
      fireEvent.pointerDown(logoElement, { pointerId: 1, clientX: 10, clientY: 10 });
      fireEvent.pointerUp(logoElement, { pointerId: 1, clientX: 10, clientY: 10 });
    }).not.toThrow();
  });

  it('shows a support code for an internal API error without exposing server details', async () => {
    api.post.mockRejectedValue({ response: { data: { success: false, error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor', details: { rawError: 'private database detail' } } } } });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Crear plantilla/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Usar diseño oscuro' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('INTERNAL_ERROR');
    expect(screen.queryByText(/private database detail/)).toBeNull();
  });

  it('shows a clear safe message instead of the raw Axios text on a server failure', async () => {
    api.post.mockRejectedValue({ message: 'Request failed with status code 500', response: { status: 500, data: {} } });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Crear plantilla/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Usar diseño oscuro' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos completar la acción ahora.');
    expect(screen.queryByText('Request failed with status code 500')).toBeNull();
  });
});
