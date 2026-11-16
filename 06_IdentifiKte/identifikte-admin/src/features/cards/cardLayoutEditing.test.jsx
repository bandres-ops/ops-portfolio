import { describe, expect, it } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';
import { premiumLightCardLayout, cardLayoutSchema, newElement } from './cardLayout';
import { resizeCardCanvas, resizeCardElement } from './cardLayoutEditing';
import CardLayoutRenderer from './CardLayoutRenderer';

describe('card editor sizing', () => {
  it('resizes text and its font together in either direction', () => {
    const item = newElement('TEXT', 5, 5);
    const layout = { width_mm: 85.6, height_mm: 53.98 };
    const bigger = resizeCardElement(item, 15, 0, layout);
    expect(bigger.width_mm).toBe(45);
    expect(bigger.style.font_size_mm).toBe(6);
    const smaller = resizeCardElement(item, -15, 0, layout);
    expect(smaller.width_mm).toBe(15);
    expect(smaller.style.font_size_mm).toBe(2);
  });
  it('resizes QR and logos with either axis while preserving squares and QR minimum', () => {
    for (const type of ['QR', 'IMAGE']) {
      const item = newElement(type, 5, 5);
      const larger = resizeCardElement(item, 0, 4, { width_mm: 85.6, height_mm: 53.98 }, true);
      expect(larger.width_mm).toBe(20);
      expect(larger.height_mm).toBe(20);
      const small = resizeCardElement(item, -100, -100, { width_mm: 85.6, height_mm: 53.98 });
      expect(small.width_mm).toBe(type === 'QR' ? 16 : 1);
    }
  });
  it('keeps snapped shapes within the exact card edge', () => {
    const item = newElement('SHAPE', 10, 10);
    const resized = resizeCardElement(item, 100, 100, { width_mm: 85.6, height_mm: 53.98 }, true);
    expect(resized.x_mm + resized.width_mm).toBe(85.6);
    expect(resized.y_mm + resized.height_mm).toBe(53.98);
  });
  it('preserves both faces, fields and printable bounds in portrait and landscape', () => {
    const original = premiumLightCardLayout();
    const portrait = resizeCardCanvas(original, 53.98, 85.6);
    expect(cardLayoutSchema.safeParse(portrait).success).toBe(true);
    expect(portrait.orientation).toBe('PORTRAIT');
    for (const face of ['front', 'back']) {
      expect(portrait[face].elements.map(e => [e.id, e.data])).toEqual(original[face].elements.map(e => [e.id, e.data]));
      for (const e of portrait[face].elements) {
        expect(e.x_mm + e.width_mm).toBeLessThanOrEqual(53.98000001);
        expect(e.y_mm + e.height_mm).toBeLessThanOrEqual(85.60000001);
      }
    }
    expect(cardLayoutSchema.safeParse(resizeCardCanvas(portrait, 85.6, 53.98)).success).toBe(true);
    expect(original.orientation).toBe('LANDSCAPE');
  });
  it('preserves customized content and the proportions of QR frames when changing orientation', () => {
    const layout = premiumLightCardLayout();
    layout.front.elements.find(e => e.type === 'TEXT').data.content = 'Mi texto personalizado';
    const portrait = resizeCardCanvas(layout, 53.98, 85.6);
    expect(cardLayoutSchema.safeParse(portrait).success).toBe(true);
    expect(portrait.front.elements.some(e => e.data.content === 'Mi texto personalizado')).toBe(true);
    for (const original of layout.front.elements.filter(e => e.width_mm === e.height_mm)) {
      const updated = portrait.front.elements.find(e => e.id === original.id);
      expect(updated.width_mm).toBe(updated.height_mm);
    }
  });
  it('recognizes base designs after database JSON keys have been reordered', () => {
    const layout = JSON.parse(JSON.stringify(premiumLightCardLayout(), (_key, value) => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).reverse()) : value));
    const portrait = resizeCardCanvas(layout, 53.98, 85.6);
    const name = portrait.front.elements.find(e => e.data.field === 'participant.full_name');
    expect(name.width_mm).toBe(45.98);
    expect(name.style.align).toBe('middle');
  });
  it('puts the resize hit target above every artwork layer and outside the print clip', () => {
    const layout = premiumLightCardLayout();
    const selected = layout.front.elements.find(e => e.type === 'DYNAMIC_TEXT');
    const onResizeStart = vi.fn();
    const { container } = render(<CardLayoutRenderer layout={layout} selectedId={selected.id} editor onResizeStart={onResizeStart} />);
    const overlay = container.querySelector('[data-card-selection]');
    expect(overlay.parentElement.tagName).toBe('svg');
    expect(overlay).toBe(container.querySelector('svg').lastElementChild);
    fireEvent.pointerDown(container.querySelector('[data-card-resize]'));
    expect(onResizeStart).toHaveBeenCalledWith(expect.anything(), selected);
  });
});
