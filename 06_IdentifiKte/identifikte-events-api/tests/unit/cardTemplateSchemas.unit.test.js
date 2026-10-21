import { describe, expect, it } from 'vitest';
import schemas from '../../src/validation/cardTemplateSchemas.js';
const { cardDecorationShapes, cardTemplateLayoutSchema } = schemas;

const uuid = () => require('crypto').randomUUID();
const layout = () => ({ width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3,
  front: { background: { color: '#ffffff' }, elements: [{ id: uuid(), type: 'QR', x_mm: 55, y_mm: 14, width_mm: 25, height_mm: 25, rotation_deg: 0, z_index: 0, visible: true, style: {}, data: { field: 'credential.qr' } }] }, back: null });

describe('card template layout validation', () => {
  it('keeps all premium decorative shapes accepted by the API', () => {
    expect(cardDecorationShapes).toEqual(expect.arrayContaining([
      'DIAGONAL_LINE', 'DOT_GRID', 'CONTOUR_LINES', 'CONCENTRIC_ARCS',
    ]));
    for (const shape of cardDecorationShapes) {
      const candidate = layout();
      candidate.front.elements.push({ id: uuid(), type: 'SHAPE', x_mm: 0, y_mm: 0, width_mm: 20, height_mm: 20, rotation_deg: 0, z_index: 1, visible: true, style: { fill: '#123f30', stroke: null, stroke_width_mm: 0, corner_radius_mm: 0 }, data: { shape } });
      expect(cardTemplateLayoutSchema.safeParse(candidate).success, shape).toBe(true);
    }
  });
  it('accepts physical geometry and optional back while enforcing safe area', () => {
    expect(cardTemplateLayoutSchema.safeParse(layout()).success).toBe(true);
    expect(cardTemplateLayoutSchema.safeParse({ ...layout(), safe_margin_mm: 27 }).success).toBe(false);
  });
  it('defaults organization logos to a framed circular crop and validates frame controls', () => {
    const candidate = layout();
    const logo = { id: uuid(), type: 'IMAGE', x_mm: 5, y_mm: 5, width_mm: 16, height_mm: 16, rotation_deg: 0, z_index: 1, visible: true, style: { fit: 'cover' }, data: { source: 'organization.logo' } };
    candidate.front.elements.push(logo);
    const parsed = cardTemplateLayoutSchema.parse(candidate);
    expect(parsed.front.elements[1].style).toMatchObject({ fit: 'cover', frame_color: '#00a86b', frame_background_color: '#ffffff', frame_width_mm: 0.8 });
    expect(cardTemplateLayoutSchema.safeParse({ ...candidate, front: { ...candidate.front, elements: [{ ...logo, style: { fit: 'cover', frame_color: 'red', frame_width_mm: 0.8 } }] } }).success).toBe(false);
    expect(cardTemplateLayoutSchema.safeParse({ ...candidate, front: { ...candidate.front, elements: [{ ...logo, style: { fit: 'cover', frame_color: '#00a86b', frame_width_mm: 3.1 } }] } }).success).toBe(false);
  });
  it('accepts editable waves and rounded decorative shapes for premium templates', () => {
    const candidate = layout();
    candidate.front.elements.push({ id: uuid(), type: 'SHAPE', x_mm: 0, y_mm: 38, width_mm: 85.6, height_mm: 15.98, rotation_deg: 0, z_index: 1, visible: true, style: { fill: '#123f30', stroke: null, stroke_width_mm: 0, corner_radius_mm: 0 }, data: { shape: 'WAVE' } });
    candidate.front.elements.push({ id: uuid(), type: 'SHAPE', x_mm: 6, y_mm: 38, width_mm: 31, height_mm: 7, rotation_deg: 0, z_index: 2, visible: true, style: { fill: '#126044', stroke: null, stroke_width_mm: 0, corner_radius_mm: 2.5 }, data: { shape: 'RECTANGLE' } });
    const parsed = cardTemplateLayoutSchema.parse(candidate);
    expect(parsed.front.elements[1].data.shape).toBe('WAVE');
    expect(parsed.front.elements[2].style.corner_radius_mm).toBe(2.5);
    candidate.front.elements.push({ id: uuid(), type: 'SHAPE', x_mm: 34, y_mm: 3, width_mm: 5, height_mm: 6, rotation_deg: 0, z_index: 3, visible: true, style: { fill: null, stroke: '#13c981', stroke_width_mm: 0.2, corner_radius_mm: 0 }, data: { shape: 'IDENTIFIKTE_MARK' } });
    candidate.front.elements.push({ id: uuid(), type: 'SHAPE', x_mm: 55, y_mm: 0, width_mm: 25, height_mm: 53, rotation_deg: 0, z_index: 4, visible: true, style: { fill: '#123f30', stroke: null, stroke_width_mm: 0, corner_radius_mm: 0 }, data: { shape: 'DIAGONAL_PANEL' } });
    for (const [shape, x, y, width, height] of [['DOT_GRID', 63, 2, 20, 10], ['CONTOUR_LINES', 50, 1, 30, 12], ['CONCENTRIC_ARCS', 0, 0, 27, 53]]) candidate.front.elements.push({ id: uuid(), type: 'SHAPE', x_mm: x, y_mm: y, width_mm: width, height_mm: height, rotation_deg: 0, z_index: 5, visible: true, style: { fill: '#13c981', stroke: '#b58d43', stroke_width_mm: 0.2, corner_radius_mm: 0 }, data: { shape } });
    candidate.front.elements.push({ id: uuid(), type: 'TEXT', x_mm: 4, y_mm: 4, width_mm: 24, height_mm: 8, rotation_deg: 0, z_index: 4, visible: true, style: { font_family: 'SERIF', font_size_mm: 5, font_weight: '700', align: 'start', color: '#17202a', line_height: 1.2, letter_spacing_mm: 0 }, data: { content: 'Laura Torres' } });
    expect(cardTemplateLayoutSchema.safeParse(candidate).success).toBe(true);
  });
  it('rejects non-allowlisted variables, arbitrary fields and unsafe QR geometry', () => {
    const badField = layout(); badField.front.elements[0] = { ...badField.front.elements[0], type: 'DYNAMIC_TEXT', data: { field: 'participant.email' }, style: {} };
    expect(cardTemplateLayoutSchema.safeParse(badField).success).toBe(false);
    const unsafe = layout(); unsafe.front.elements[0].width_mm = 15;
    expect(cardTemplateLayoutSchema.safeParse(unsafe).success).toBe(false);
    const injected = layout(); injected.front.elements[0].data.qrPayload = 'p1-secret';
    expect(cardTemplateLayoutSchema.safeParse(injected).success).toBe(false);
    const pastedP1 = layout(); pastedP1.front.elements[0] = { ...pastedP1.front.elements[0], type: 'TEXT', data: { content: `idk:p1:${'a'.repeat(64)}` }, style: { font_family: 'INTER', font_size_mm: 4, font_weight: '400', align: 'start', color: '#17202a', line_height: 1.2 } };
    expect(cardTemplateLayoutSchema.safeParse(pastedP1).success).toBe(false);
    expect(cardTemplateLayoutSchema.safeParse({ ...layout(), expression: 'process.env' }).success).toBe(false);
  });
});
