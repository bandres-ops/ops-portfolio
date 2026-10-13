import { describe, expect, it } from 'vitest';
import schemas from '../../src/validation/cardTemplateSchemas.js';
const { cardTemplateLayoutSchema } = schemas;

const uuid = () => require('crypto').randomUUID();
const layout = () => ({ width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3,
  front: { background: { color: '#ffffff' }, elements: [{ id: uuid(), type: 'QR', x_mm: 55, y_mm: 14, width_mm: 25, height_mm: 25, rotation_deg: 0, z_index: 0, visible: true, style: {}, data: { field: 'credential.qr' } }] }, back: null });

describe('card template layout validation', () => {
  it('accepts physical geometry and optional back while enforcing safe area', () => {
    expect(cardTemplateLayoutSchema.safeParse(layout()).success).toBe(true);
    expect(cardTemplateLayoutSchema.safeParse({ ...layout(), safe_margin_mm: 27 }).success).toBe(false);
  });
  it('rejects non-allowlisted variables, arbitrary fields and unsafe QR geometry', () => {
    const badField = layout(); badField.front.elements[0] = { ...badField.front.elements[0], type: 'DYNAMIC_TEXT', data: { field: 'participant.email' }, style: {} };
    expect(cardTemplateLayoutSchema.safeParse(badField).success).toBe(false);
    const unsafe = layout(); unsafe.front.elements[0].width_mm = 24;
    expect(cardTemplateLayoutSchema.safeParse(unsafe).success).toBe(false);
    const injected = layout(); injected.front.elements[0].data.qrPayload = 'p1-secret';
    expect(cardTemplateLayoutSchema.safeParse(injected).success).toBe(false);
    const pastedP1 = layout(); pastedP1.front.elements[0] = { ...pastedP1.front.elements[0], type: 'TEXT', data: { content: `idk:p1:${'a'.repeat(64)}` }, style: { font_family: 'INTER', font_size_mm: 4, font_weight: '400', align: 'start', color: '#17202a', line_height: 1.2 } };
    expect(cardTemplateLayoutSchema.safeParse(pastedP1).success).toBe(false);
    expect(cardTemplateLayoutSchema.safeParse({ ...layout(), expression: 'process.env' }).success).toBe(false);
  });
});
