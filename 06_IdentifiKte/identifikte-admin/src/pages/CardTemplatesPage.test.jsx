import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CardTemplatesPage from './CardTemplatesPage';
import api from '../services/api';

vi.mock('../services/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { organizationName: 'Organización de prueba' } }) }));
vi.mock('../components/layout/Sidebar', () => ({ Sidebar: () => <nav aria-label="Navegación" /> }));
vi.mock('../features/cards/CardLayoutRenderer', () => ({ default: ({ onPointerDown }) => <div data-testid="card-preview-element" onPointerDown={(event) => { event.currentTarget.setPointerCapture = () => {}; onPointerDown?.(event, { id: 'logo-test', x_mm: 7, y_mm: 7, width_mm: 16, height_mm: 16 }); }} /> }));

const renderPage = () => render(<MemoryRouter><CardTemplatesPage /></MemoryRouter>);

describe('CardTemplatesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation(async (url) => url.endsWith('/capabilities') ? { data: { data: { artworkVersion: 2 } } } : url.endsWith('/branding')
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
      if (url.endsWith('/capabilities')) return { data: { data: { artworkVersion: 2 } } };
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
      if (url.endsWith('/capabilities')) return { data: { data: { artworkVersion: 2 } } };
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

  it('applies a premium base to an existing draft and saves it without publishing', async () => {
    const template = { id: 'template-2', name: 'Noche esmeralda 2', status: 'DRAFT', draft_layout: { width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3, front: { background: { color: '#ffffff' }, elements: [] }, back: null }, versions: [] };
    api.get.mockImplementation(async (url) => {
      if (url.endsWith('/capabilities')) return { data: { data: { artworkVersion: 2 } } };
      if (url.endsWith('/branding')) return { data: { data: { branding: null } } };
      if (url.endsWith('/card-templates/template-2')) return { data: { data: template } };
      return { data: { data: { templates: [template] } } };
    });
    api.patch.mockResolvedValue({ data: { data: { draft_layout: null } } });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Abrir plantilla Noche esmeralda 2' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cambiar diseño base' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aplicar Esencial claro' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Se aplicó Esencial claro al borrador.');
    fireEvent.click(screen.getByRole('button', { name: /Guardar borrador/ }));

    await waitFor(() => expect(api.patch).toHaveBeenCalledOnce());
    const [, savedDraft] = api.patch.mock.calls[0];
    const shapes = savedDraft.layout.front.elements.filter((element) => element.type === 'SHAPE').map((element) => element.data.shape);
    expect(shapes).toContain('TOP_SWEEP');
    expect(shapes).toContain('FOOTER_SWEEP');
    expect(shapes).toContain('ICON_PHONE');
    expect(shapes.filter((shape) => shape === 'FOOTER_SWEEP')).toHaveLength(1);
    expect(savedDraft.layout.front.elements.filter((element) => element.type === 'QR')).toHaveLength(1);
    expect(savedDraft.layout.back.elements.some((element) => element.type === 'QR')).toBe(false);
    expect(savedDraft.layout.back.elements.some((element) => element.data.content === 'Teléfonos útiles')).toBe(true);
    expect(savedDraft.layout.back.elements.some((element) => element.data.shape === 'IDENTIFIKTE_MARK')).toBe(true);
    expect(api.post).not.toHaveBeenCalled();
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
