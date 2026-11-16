import cardArtwork from '../../../../shared/cardArtwork.cjs';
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
  styled('DYNAMIC_TEXT', z.object({ field: z.enum(Object.keys(cardFieldLabels)), role_label: z.string().max(40).optional() }).strict(), textStyle),
  styled('IMAGE', z.object({ source: z.literal('organization.logo') }).strict(), z.object({
    fit: z.enum(['contain', 'cover']).default('cover'),
    frame_color: color.default('#00a86b'),
    frame_background_color: color.default('#ffffff'),
    frame_width_mm: z.number().min(0).max(3).default(0.8),
  }).strict()),
  styled('QR', z.object({ field: z.literal('credential.qr') }).strict(), z.object({}).strict()).refine((e) => e.width_mm === e.height_mm && e.width_mm >= 16 && e.rotation_deg === 0, 'QR requiere 16 mm mínimo, proporción 1:1 y rotación 0'),
  styled('SHAPE', z.object({ shape: z.enum(['RECTANGLE', 'LINE', 'CIRCLE', 'WAVE', 'RINGS', 'IDENTIFIKTE_MARK', 'DIAGONAL_PANEL', 'DIAGONAL_LINE', 'DOT_GRID', 'CONTOUR_LINES', 'CONCENTRIC_ARCS', ...cardArtwork.artworkShapes]) }).strict(), z.object({ fill: color.nullable(), stroke: color.nullable(), font_size_mm: z.number().min(1).max(8).optional(), text_color: color.optional(), stroke_width_mm: z.number().min(0).max(5), corner_radius_mm: z.number().min(0).max(20).default(0) }).strict()),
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
  const light = variant === 'light'; const portrait = orientation === 'PORTRAIT';
  const width = portrait ? 53.98 : 85.6; const height = portrait ? 85.6 : 53.98;
  const c = light ? { background: '#f4f0e6', ink: '#073f35', muted: '#59635d', gold: '#bd994d', line: '#d8c8a8', green: '#07513f', watermark: '#eae4d6' }
    : { background: '#101b20', ink: '#f5f1e7', muted: '#bccdc4', gold: '#c5a365', line: '#675c40', green: '#087257', watermark: '#1b2b2b' };
  const sensitive = element => ({ ...element, visibility_rule: 'EMERGENCY' });
  const line = (x, y, w) => shape(x, y, w, 1, 'LINE', null, c.gold, .13, 0, 10);
  const icon = (kind, x, y, size, color = c.ink) => shape(x, y, size, size, kind, null, color, .25, 0, 25);
  const logo = (x, y, size) => ({ ...newElement('IMAGE', x, y), width_mm: size, height_mm: size, z_index: 20,
    style: { fit: 'contain', frame_color: c.gold, frame_background_color: c.background, frame_width_mm: .35 } });
  const dyn = (box, field, size, weight = '500', align = 'start', color = c.ink) => dynamic(...box, field, color, size, weight, align, 30);
  const ornament = () => [shape(0, 0, portrait ? 24 : 31, portrait ? 11 : 9, 'TOP_SWEEP', c.green, c.gold, .13, 0, 1),
    shape(0, height - (portrait ? 7.3 : 4), width, portrait ? 7.3 : 4, 'FOOTER_SWEEP', c.green, c.gold, .13, 0, 2)];
  const front = ornament();
  front.push(logo(portrait ? 16.99 : 5, portrait ? 7.8 : 4, portrait ? 20 : 14));
  front.push(dyn(portrait ? [4, 28.3, 45.98, 4.5] : [22, 5, 57.6, 5], 'organization.name', 3.3, '700', portrait ? 'middle' : 'start'));
  const role = portrait ? [13.2, 33.6, 27.58, 4.4] : [23, 12.6, 27.58, 4.4];
  front.push(shape(...role, 'RECTANGLE', c.green, null, 0, 2.2, 20));
  front.push(line(portrait ? 6 : 16, role[1] + 1.7, 5.2), line(role[0] + role[2] + 2, role[1] + 1.7, 5.2));
  front.push(dyn([role[0] + 1, role[1] + .6, role[2] - 2, role[3] - 1], 'participant.credential_role', 2.3, '700', 'middle', '#ffffff'));
  front.push(dyn(portrait ? [4, 39.2, 45.98, 5.5] : [5, 22, 52, 6], 'participant.full_name', portrait ? 3.9 : 3.7, '700', portrait ? 'middle' : 'start'));
  front.push({ ...dyn(portrait ? [5, 45, 43.98, 3.6] : [5, 29, 52, 4], 'participant.document_number', 2.4, '500', portrait ? 'middle' : 'start', c.muted), visibility_rule: 'DOCUMENT' });
  const rowY = portrait ? 50.8 : 35.5;
  const ruleWidth = portrait ? 43.98 : 51;
  front.push(sensitive(line(5, rowY - 2, ruleWidth)), sensitive(line(5, rowY + 7.2, ruleWidth)));
  front.push(sensitive(shape(5.5, rowY + 1, 4.5, 4.5, 'CIRCLE', c.green, null, 0, 0, 20)), sensitive(icon('ICON_PHONE', 6.25, rowY + 1.75, 3, '#ffffff')));
  front.push(sensitive(shape(11.6, rowY, 1, 6.2, 'VERTICAL_LINE', null, c.gold, .16, 0, 20)));
  front.push(sensitive(text(14, rowY, portrait ? 34.98 : 41.5, 2.8, 'Contacto de emergencia', c.ink, 2.15, '700', 'start', 30)));
  front.push(sensitive(dyn([14, rowY + 3, portrait ? 34.98 : 41.5, 3.8], 'participant.emergency_contact', 2.05)));
  const qrX = portrait ? 18.99 : 63.6; const qrY = portrait ? 61.6 : 24;
  front.push(shape(qrX - 1.2, qrY - 1.2, 18.4, 18.4, 'RECTANGLE', '#ffffff', c.green, .3, 1.2, 40));
  front.push({ ...newElement('QR', qrX, qrY), width_mm: 16, height_mm: 16, z_index: 50 });
  const brandY = portrait ? 79.4 : 46.7;
  front.push(shape(portrait ? 18 : 63, brandY, 2.6, 3, 'IDENTIFIKTE_MARK', null, c.ink, 0, 0, 60));
  front.push(text(portrait ? 21.6 : 66.6, brandY + .2, 18, 2.8, 'Identifikte', c.ink, 1.9, '600', 'start', 60));
  const back = ornament();
  back.push(shape(portrait ? 35 : 62, portrait ? 5.5 : 17, portrait ? 18 : 19, 23, 'IDENTIFIKTE_MARK', null, c.watermark, 0, 0, 5));
  back.push(logo(portrait ? 7 : 5, portrait ? 9.5 : 4, portrait ? 18 : 13));
  back.push(dyn(portrait ? [5, 28, 43.98, 4.5] : [21, 6, 59.6, 5], 'organization.name', 3.3, '700'));
  const emailY = portrait ? 35 : 19; const phoneY = portrait ? 40.3 : 24;
  for (const [y, field, kind] of [[emailY, 'organization.email', 'ICON_MAIL'], [phoneY, 'organization.phone', 'ICON_PHONE']]) {
    back.push(icon(kind, 7, y, 3.3));
    back.push(shape(13.2, y - .2, 1, 3.7, 'VERTICAL_LINE', null, c.gold, .14, 0, 20));
    back.push(dyn([16, y - .2, portrait ? 32.98 : 42, 4.2], field, 2.55));
  }
  back.push(line(5, portrait ? 46.7 : 28.7, portrait ? 43.98 : 51));
  const titleY = portrait ? 50.5 : 30.5;
  back.push(text(portrait ? 12 : 14, titleY, portrait ? 29.98 : 34, 4, 'Teléfonos útiles', c.ink, 2.8, '700', 'middle'));
  back.push(line(5.7, titleY + 1.5, portrait ? 4.5 : 6), line(portrait ? 44 : 50.5, titleY + 1.5, portrait ? 4.3 : 5.5));
  const table = shape(portrait ? 4.5 : 5, portrait ? 56.3 : 35.2, portrait ? 44.98 : 51, portrait ? 20 : 14.3, 'USEFUL_PHONE_TABLE', null, c.line, .13, 1.8, 25);
  table.style.text_color = c.ink; table.style.font_size_mm = portrait ? 2.55 : 2.25;
  back.push(table);
  return { width_mm: width, height_mm: height, orientation, bleed_mm: 0, safe_margin_mm: 3,
    front: { background: { color: c.background }, elements: front }, back: { background: { color: c.background }, elements: back } };
};
export const premiumLightCardLayout = (orientation) => premiumLayout('light', orientation);
export const premiumDarkCardLayout = (orientation) => premiumLayout('dark', orientation);
export const basicCardLayout = premiumDarkCardLayout;

export const resolveDynamicField = cardGeometry.resolveDynamicField;
