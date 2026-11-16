import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CardTemplatesPage from './CardTemplatesPage';
import { premiumLightCardLayout } from '../features/cards/cardLayout';
import api from '../services/api';
vi.mock('../services/api', () => ({ default: { get: vi.fn(), patch: vi.fn() } }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { organizationName: 'Mi organización' } }) }));
vi.mock('../components/layout/Sidebar', () => ({ Sidebar: () => <nav /> }));
let template;
const open = async () => {
  render(<MemoryRouter><CardTemplatesPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Abrir plantilla Prueba' }));
  await screen.findByRole('button', { name: 'Guardar borrador' });
};
const save = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledOnce());
  return api.patch.mock.calls[0][1].layout;
};
describe('card designer interactions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    template = { id: 'template', name: 'Prueba', status: 'DRAFT', draft_layout: premiumLightCardLayout(), versions: [] };
    api.get.mockImplementation(async (url) => ({ data: { data: url.endsWith('/branding') ? { branding: null } : url.endsWith('/template') ? template : { templates: [template] } } }));
    api.patch.mockResolvedValue({ data: { data: {} } });
  });
  it('saves a portrait design with both faces and restores landscape without shrinking text or logos', async () => {
    await open();
    const select = screen.getByRole('combobox', { name: 'Orientación del carnet' });
    fireEvent.change(select, { target: { value: 'PORTRAIT' } });
    expect(document.querySelector('svg[aria-label="Carnet de participante"]')).toHaveAttribute('height', '85.6mm');
    const saved = await save();
    expect(saved).toMatchObject({ orientation: 'PORTRAIT', width_mm: 53.98, height_mm: 85.6 });
    expect(saved.back.elements.length).toBeGreaterThan(0);
    api.patch.mockClear();
    fireEvent.change(select, { target: { value: 'LANDSCAPE' } });
    const returned = await save();
    for (const original of template.draft_layout.front.elements) {
      const next = returned.front.elements.find(e => e.id === original.id);
      if (original.style.font_size_mm) expect(next.style.font_size_mm).toBeCloseTo(original.style.font_size_mm);
      if (original.type === 'IMAGE') expect(next.width_mm).toBeCloseTo(original.width_mm);
    }
  });
  it('creates a populated reverse for a legacy one-sided draft, and supports undo', async () => {
    template.draft_layout.back = null;
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Diseñar el reverso' }));
    expect(screen.getByText('Vista previa · Reverso')).toBeInTheDocument();
    expect(document.querySelector('svg[aria-label="Carnet de participante"]')).toHaveTextContent('Teléfonos útiles');
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(screen.getByText('Vista previa · Frente')).toBeInTheDocument();
    expect((await save()).back).toBeNull();
  });
  it('repairs an empty reverse without replacing the customized front', async () => {
    template.draft_layout.back.elements = [];
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Ver reverso' }));
    fireEvent.click(screen.getByRole('button', { name: 'Agregar diseño al reverso' }));
    const saved = await save();
    expect(saved.front).toEqual(template.draft_layout.front);
    expect(saved.back.elements.some(e => e.data.content === 'Teléfonos útiles')).toBe(true);
  });
  it('drags the actual SVG resize handle and saves a larger text with undo/redo', async () => {
    await open();
    const original = template.draft_layout.front.elements.find(e => e.data.field === 'participant.full_name');
    fireEvent.click(screen.getByRole('button', { name: 'Dato del participante · Nombre' }));
    const handle = document.querySelector('[data-card-resize]');
    const stage = document.querySelector('svg[aria-label="Carnet de participante"]').parentElement;
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 513.6, height: 323.88 });
    const pointer = (type, target, x, y) => fireEvent(target, new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));
    pointer('pointerdown', handle, 100, 100);
    pointer('pointermove', stage, 130, 100);
    pointer('pointerup', stage, 130, 100);
    expect(Number(screen.getByRole('spinbutton', { name: 'Tamaño de fuente mm' }).value)).toBeGreaterThan(original.style.font_size_mm);
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(Number(screen.getByRole('spinbutton', { name: 'Tamaño de fuente mm' }).value)).toBe(original.style.font_size_mm);
    fireEvent.click(screen.getByRole('button', { name: 'Rehacer' }));
    const saved = await save();
    expect(saved.front.elements.find(e => e.id === original.id).width_mm).toBeGreaterThan(original.width_mm);
  });
});
