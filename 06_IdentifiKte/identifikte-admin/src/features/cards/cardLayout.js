import cardGeometry from '../../../../shared/cardLayoutGeometry.cjs';
import cardData from '../../../../shared/cardData.cjs';
import { z } from 'zod';

const { cardFieldLabels } = cardData;

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const base = {
  visibility_rule: z.enum(['DOCUMENT', 'EMERGENCY']).optional(),
  id: z.string().uuid(), type: z.string(), x_mm: z.number().min(0).max(300), y_mm: z.number().min(0).max(300),
  width_mm: z.number().min(1).max(300), height_mm: z.number().min(1).max(300), rotation_deg: z.number().min(-180).max(180),
  z_index: z.number().int().min(0).max(1000), visible: z.boolean(),
};
const styled = (type, data, style) => z.object({ ...base, type: z.literal(type), data, style }).strict();
const textStyle = z.object({ font_family: z.enum(['INTER', 'ARIAL', 'SANS', 'SERIF']), font_size_mm: z.number().min(1).max(20), font_weight: z.enum(['400', '500', '600', '700']), align: z.enum(['start', 'middle', 'end']), color, line_height: z.number().min(0.8).max(2), letter_spacing_mm: z.number().min(0).max(2).default(0) }).strict();
export const cardElementSchema = z.discriminatedUnion('type', [
  styled('TEXT', z.object({ content: z.string().max(200).refine((text) => !/(?:identifikte:)?idk:p1:[a-f0-9]{64}/i.test(text), 'No se permite guardar un payload p1') }).strict(), textStyle),
  styled('DYNAMIC_TEXT', z.object({ field: z.enum(Object.keys(cardFieldLabels)) }).strict(), textStyle),
  styled('IMAGE', z.object({ source: z.literal('organization.logo') }).strict(), z.object({
    fit: z.enum(['contain', 'cover']).default('cover'),
    frame_color: color.default('#00a86b'),
    frame_background_color: color.default('#ffffff'),
    frame_width_mm: z.number().min(0).max(3).default(0.8),
  }).strict()),
  styled('QR', z.object({ field: z.literal('credential.qr') }).strict(), z.object({}).strict()).refine((e) => e.width_mm === e.height_mm && e.width_mm >= 16 && e.rotation_deg === 0, 'QR requiere 16 mm mínimo, proporción 1:1 y rotación 0'),
  styled('SHAPE', z.object({ shape: z.enum(['RECTANGLE', 'LINE', 'CIRCLE', 'WAVE', 'RINGS', 'IDENTIFIKTE_MARK', 'DIAGONAL_PANEL', 'DIAGONAL_LINE', 'DOT_GRID', 'CONTOUR_LINES', 'CONCENTRIC_ARCS']) }).strict(), z.object({ fill: color.nullable(), stroke: color.nullable(), stroke_width_mm: z.number().min(0).max(5), corner_radius_mm: z.number().min(0).max(20).default(0) }).strict()),
]);
const side = z.object({ background: z.object({ color }).strict(), elements: z.array(cardElementSchema).max(100) }).strict();
export const cardLayoutSchema = z.object({
  width_mm: z.number().min(30).max(300), height_mm: z.number().min(30).max(300),
  orientation: z.enum(['LANDSCAPE', 'PORTRAIT']), bleed_mm: z.number().min(0).max(10), safe_margin_mm: z.number().min(0).max(30),
  front: side, back: side.nullable(),
}).strict().superRefine((layout, ctx) => {
  if (layout.width_mm === layout.height_mm || (layout.orientation === 'LANDSCAPE' && layout.width_mm <= layout.height_mm) || (layout.orientation === 'PORTRAIT' && layout.width_mm >= layout.height_mm)) ctx.addIssue({ code: 'custom', path: ['orientation'], message: 'La orientación no coincide con las dimensiones' });
  if (layout.safe_margin_mm * 2 >= Math.min(layout.width_mm, layout.height_mm)) ctx.addIssue({ code: 'custom', path: ['safe_margin_mm'], message: 'Margen seguro fuera del área útil' });
  for (const [sideName, sideValue] of [['front', layout.front], ['back', layout.back]]) for (const item of sideValue?.elements || []) {
    if (item.x_mm + item.width_mm > layout.width_mm + 1 || item.y_mm + item.height_mm > layout.height_mm + 1) ctx.addIssue({ code: 'custom', path: [sideName, 'elements'], message: 'Elemento fuera del carnet' });
  }
});

export const newElement = (type, x = 10, y = 10) => {
  const common = { id: crypto.randomUUID(), type, x_mm: x, y_mm: y, width_mm: 30, height_mm: 8, rotation_deg: 0, z_index: 1, visible: true };
  const text = { font_family: 'INTER', font_size_mm: 4, font_weight: '600', align: 'start', color: '#17202a', line_height: 1.2, letter_spacing_mm: 0 };
  if (type === 'TEXT') return { ...common, data: { content: 'Texto' }, style: text };
  if (type === 'DYNAMIC_TEXT') return { ...common, data: { field: 'participant.full_name' }, style: text };
  if (type === 'IMAGE') return { ...common, width_mm: 16, height_mm: 16, data: { source: 'organization.logo' }, style: { fit: 'cover', frame_color: '#00a86b', frame_background_color: '#ffffff', frame_width_mm: 0.8 } };
  if (type === 'QR') return { ...common, x_mm: x, y_mm: y, width_mm: 16, height_mm: 16, rotation_deg: 0, data: { field: 'credential.qr' }, style: {} };
  return { ...common, data: { shape: 'RECTANGLE' }, style: { fill: '#ffffff', stroke: '#17202a', stroke_width_mm: 0.3, corner_radius_mm: 0 } };
};

const shape = (x, y, width, height, kind, fill, stroke = null, strokeWidth = 0, radius = 0, zIndex = 1) => ({
  ...newElement('SHAPE', x, y), width_mm: width, height_mm: height, z_index: zIndex,
  data: { shape: kind }, style: { fill, stroke, stroke_width_mm: strokeWidth, corner_radius_mm: radius },
});
const text = (x, y, width, height, content, color, size, weight = '500', align = 'start', zIndex = 20, fontFamily = 'INTER', letterSpacing = 0) => ({
  ...newElement('TEXT', x, y), width_mm: width, height_mm: height, z_index: zIndex,
  data: { content }, style: { font_family: fontFamily, font_size_mm: size, font_weight: weight, align, color, line_height: 1.2, letter_spacing_mm: letterSpacing },
});
const dynamic = (x, y, width, height, field, color, size, weight = '500', align = 'start', zIndex = 20, fontFamily = 'INTER', letterSpacing = 0) => ({
  ...newElement('DYNAMIC_TEXT', x, y), width_mm: width, height_mm: height, z_index: zIndex,
  data: { field }, style: { font_family: fontFamily, font_size_mm: size, font_weight: weight, align, color, line_height: 1.2, letter_spacing_mm: letterSpacing },
});

const premiumLayout = (variant = 'dark', orientation = 'LANDSCAPE') => {
  const light = variant === 'light';
  const portrait = orientation === 'PORTRAIT';
  const width = portrait ? 53.98 : 85.6; const height = portrait ? 85.6 : 53.98;
  const colors = light
    ? { background: '#f4f0e6', ink: '#123e34', muted: '#59635d', accent: '#b58d43', green: '#07513f', line: '#d9ccb2', watermark: '#eae4d6' }
    : { background: '#101b20', ink: '#f5f1e7', muted: '#b9cbc2', accent: '#c5a365', green: '#087257', line: '#294138', watermark: '#1b2b2b' };
  const sensitive = (element, rule) => ({ ...element, visibility_rule: rule });
  const ornament = () => [
    shape(0, 0, portrait ? 20 : 26, 10, 'DIAGONAL_PANEL', colors.green, null, 0, 0, 1),
    shape(0, 0, portrait ? 20 : 26, 9, 'DIAGONAL_LINE', null, colors.accent, 0.18, 0, 2),
    shape(width - 17, 1, 15, 5, 'DOT_GRID', colors.line, null, 0, 0, 2),
    shape(0, height - 6, width, 6, 'WAVE', colors.green, null, 0, 0, 3),
    shape(0, height - 3.6, width, 3.6, 'WAVE', light ? '#083c30' : '#064638', null, 0, 0, 4),
    shape(0, height - 3.3, width, 3.3, 'RECTANGLE', colors.green, null, 0, 0, 4),
    shape(1, 2, 7, 5, 'CONTOUR_LINES', null, colors.line, 0.1, 0, 1),
    shape(width - 12, height - 5, 11, 4, 'CONCENTRIC_ARCS', null, colors.line, 0.08, 0, 2),
  ];
  const logo = (x, y, size) => ({ ...newElement('IMAGE', x, y), width_mm: size, height_mm: size, z_index: 15,
    style: { fit: 'contain', frame_color: colors.accent, frame_background_color: colors.background, frame_width_mm: 0.4 } });
  const dyn = (box, field, size, weight = '500', align = 'start', color = colors.ink) => dynamic(...box, field, color, size, weight, align);
  const front = ornament();
  front.push(logo(portrait ? 19.99 : 6, portrait ? 6 : 5, portrait ? 14 : 13));
  front.push(dyn(portrait ? [4, 22, 45.98, 5] : [22, 5.5, 57.6, 5], 'organization.name', 3.3, '700', portrait ? 'middle' : 'start'));
  const roleBox = portrait ? [12.99, 28.5, 28, 5.2] : [22, 12.5, 28, 4.8];
  front.push(shape(...roleBox, 'RECTANGLE', colors.green, colors.accent, 0.15, 2.4, 15));
  front.push(dyn([roleBox[0] + 1, roleBox[1] + 0.6, roleBox[2] - 2, roleBox[3] - 1], 'participant.credential_role', 2.25, '700', 'middle', '#ffffff'));
  front.push(dyn(portrait ? [4, 35.5, 45.98, 7] : [5, 22.5, 53.5, 6.2], 'participant.full_name', 3.8, '700', portrait ? 'middle' : 'start'));
  front.push(sensitive(dyn(portrait ? [5, 43.2, 43.98, 4] : [5, 29.5, 53.5, 4], 'participant.document_number', 2.5, '500', portrait ? 'middle' : 'start', colors.muted), 'DOCUMENT'));
  front.push(sensitive(text(5, portrait ? 49.4 : 35.5, portrait ? 43.98 : 53.5, 3, 'Contacto de emergencia', colors.ink, 2.1, '700'), 'EMERGENCY'));
  front.push(sensitive(dyn([5, portrait ? 53 : 39, portrait ? 43.98 : 53.5, 3.6], 'participant.emergency_contact_name', 2.4), 'EMERGENCY'));
  front.push(sensitive(dyn([5, portrait ? 56.8 : 43, portrait ? 43.98 : 53.5, 3.4], 'participant.emergency_contact_phone', 2.4), 'EMERGENCY'));
  const qrX = portrait ? 17.99 : 63.6; const qrY = portrait ? 62 : 24;
  front.push(shape(qrX - 1.3, qrY - 1.3, 20.6, 20.6, 'RECTANGLE', '#ffffff', colors.green, 0.35, 1.2, 40));
  front.push({ ...newElement('QR', qrX, qrY), width_mm: 18, height_mm: 18, z_index: 50 });
  front.push(shape(portrait ? 17.5 : 62, height - 2.9, 2.5, 2.8, 'IDENTIFIKTE_MARK', null, '#ffffff', 0, 0, 60));
  front.push(text(portrait ? 21 : 66, height - 2.8, 18, 2.7, 'Identifikte', '#ffffff', 1.8, '600', 'start', 60));
  const back = ornament();
  back.push(shape(portrait ? 34 : 62, portrait ? 12 : 19, portrait ? 18 : 19, 23, 'IDENTIFIKTE_MARK', null, colors.watermark, 0, 0, 5));
  back.push(logo(portrait ? 19.99 : 5, portrait ? 6 : 4, portrait ? 14 : 12));
  back.push(dyn(portrait ? [4, 22.7, 45.98, 5] : [20, 6.5, 60.6, 5], 'organization.name', 3.2, '700', portrait ? 'middle' : 'start'));
  back.push(dyn([5, portrait ? 33 : 20.5, portrait ? 43.98 : 52, 5], 'organization.email', 2.6));
  back.push(dyn([5, portrait ? 40 : 26.5, portrait ? 43.98 : 52, 4], 'organization.phone', 2.7));
  back.push(shape(5, portrait ? 47 : 32, portrait ? 43.98 : 52, 1, 'LINE', null, colors.line, 0.15, 0, 10));
  back.push(text(5, portrait ? 51 : 34.5, portrait ? 43.98 : 52, 4, 'Teléfonos útiles', colors.ink, 2.8, '700', portrait ? 'middle' : 'start'));
  back.push(dyn([5, portrait ? 58 : 39.5, portrait ? 43.98 : 52, portrait ? 18 : 10], 'organization.useful_phones', portrait ? 3 : 2.2));
  return { width_mm: width, height_mm: height, orientation, bleed_mm: 0, safe_margin_mm: 3,
    front: { background: { color: colors.background }, elements: front }, back: { background: { color: colors.background }, elements: back } };
};
export const premiumLightCardLayout = (orientation) => premiumLayout('light', orientation);
export const premiumDarkCardLayout = (orientation) => premiumLayout('dark', orientation);
export const basicCardLayout = premiumDarkCardLayout;

export const resolveDynamicField = cardGeometry.resolveDynamicField;
