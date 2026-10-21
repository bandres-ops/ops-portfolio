import { z } from 'zod';

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const base = {
  id: z.string().uuid(), type: z.string(), x_mm: z.number().min(0).max(300), y_mm: z.number().min(0).max(300),
  width_mm: z.number().min(1).max(300), height_mm: z.number().min(1).max(300), rotation_deg: z.number().min(-180).max(180),
  z_index: z.number().int().min(0).max(1000), visible: z.boolean(),
};
const styled = (type, data, style) => z.object({ ...base, type: z.literal(type), data, style }).strict();
const textStyle = z.object({ font_family: z.enum(['INTER', 'ARIAL', 'SANS']), font_size_mm: z.number().min(1).max(20), font_weight: z.enum(['400', '500', '600', '700']), align: z.enum(['start', 'middle', 'end']), color, line_height: z.number().min(0.8).max(2) }).strict();
export const cardElementSchema = z.discriminatedUnion('type', [
  styled('TEXT', z.object({ content: z.string().max(200).refine((text) => !/(?:identifikte:)?idk:p1:[a-f0-9]{64}/i.test(text), 'No se permite guardar un payload p1') }).strict(), textStyle),
  styled('DYNAMIC_TEXT', z.object({ field: z.enum(['organization.name', 'participant.full_name', 'card.card_number']) }).strict(), textStyle),
  styled('IMAGE', z.object({ source: z.literal('organization.logo') }).strict(), z.object({
    fit: z.enum(['contain', 'cover']).default('cover'),
    frame_color: color.default('#00a86b'),
    frame_width_mm: z.number().min(0).max(3).default(0.8),
  }).strict()),
  styled('QR', z.object({ field: z.literal('credential.qr') }).strict(), z.object({}).strict()).refine((e) => e.width_mm === e.height_mm && e.width_mm >= 25 && e.rotation_deg === 0, 'QR requiere 25 mm mínimo, proporción 1:1 y rotación 0'),
  styled('SHAPE', z.object({ shape: z.enum(['RECTANGLE', 'LINE', 'CIRCLE', 'WAVE']) }).strict(), z.object({ fill: color.nullable(), stroke: color.nullable(), stroke_width_mm: z.number().min(0).max(5), corner_radius_mm: z.number().min(0).max(20).default(0) }).strict()),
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
  const text = { font_family: 'INTER', font_size_mm: 4, font_weight: '600', align: 'start', color: '#17202a', line_height: 1.2 };
  if (type === 'TEXT') return { ...common, data: { content: 'Texto' }, style: text };
  if (type === 'DYNAMIC_TEXT') return { ...common, data: { field: 'participant.full_name' }, style: text };
  if (type === 'IMAGE') return { ...common, width_mm: 16, height_mm: 16, data: { source: 'organization.logo' }, style: { fit: 'cover', frame_color: '#00a86b', frame_width_mm: 0.8 } };
  if (type === 'QR') return { ...common, x_mm: 56, y_mm: 15, width_mm: 25, height_mm: 25, rotation_deg: 0, data: { field: 'credential.qr' }, style: {} };
  return { ...common, data: { shape: 'RECTANGLE' }, style: { fill: '#ffffff', stroke: '#17202a', stroke_width_mm: 0.3, corner_radius_mm: 0 } };
};

const shape = (x, y, width, height, kind, fill, stroke = null, strokeWidth = 0, radius = 0, zIndex = 1) => ({
  ...newElement('SHAPE', x, y), width_mm: width, height_mm: height, z_index: zIndex,
  data: { shape: kind }, style: { fill, stroke, stroke_width_mm: strokeWidth, corner_radius_mm: radius },
});
const text = (x, y, width, height, content, color, size, weight = '500', align = 'start', zIndex = 20) => ({
  ...newElement('TEXT', x, y), width_mm: width, height_mm: height, z_index: zIndex,
  data: { content }, style: { font_family: 'INTER', font_size_mm: size, font_weight: weight, align, color, line_height: 1.2 },
});
const dynamic = (x, y, width, height, field, color, size, weight = '500', align = 'start', zIndex = 20) => ({
  ...newElement('DYNAMIC_TEXT', x, y), width_mm: width, height_mm: height, z_index: zIndex,
  data: { field }, style: { font_family: 'INTER', font_size_mm: size, font_weight: weight, align, color, line_height: 1.2 },
});

const premiumLayout = (variant = 'dark') => {
  const light = variant === 'light';
  const colors = light
    ? { background: '#f4f0e6', primary: '#102f25', muted: '#53665e', accent: '#126044', accentBright: '#b48a37', wave: '#123f30', waveTop: '#1a6146', qrBorder: '#b48a37', pillText: '#ffffff', footer: '#f4f0e6' }
    : { background: '#071a17', primary: '#ffffff', muted: '#afc2ba', accent: '#00e887', accentBright: '#b9d4c9', wave: '#07382d', waveTop: '#0d6549', qrBorder: '#00c982', pillText: '#eafff6', footer: '#d8e8e0' };
  const elements = [
    shape(0, 38, 85.6, 15.98, 'WAVE', colors.wave, null, 0, 0, 1),
    ...(light ? [] : [shape(0, 45.5, 85.6, 8.48, 'WAVE', colors.waveTop, null, 0, 0, 2)]),
    { ...newElement('IMAGE', 6, 6), width_mm: 16.5, height_mm: 16.5, z_index: 10, style: { fit: 'cover', frame_color: colors.accent, frame_width_mm: 0.9 } },
    dynamic(26, 9, 54, 5, 'organization.name', colors.muted, 2.6, '600', 'start', 20),
    dynamic(6, 27, 49, 8, 'participant.full_name', colors.primary, 4.8, '700', 'start', 30),
    shape(6, 38, 31, 7.4, 'RECTANGLE', colors.accent, null, 0, 2.5, 40),
    text(8.5, 40.2, 27, 3.6, 'PARTICIPANTE', colors.pillText, 2.15, '700', 'middle', 41),
    shape(56.5, 20.5, 27.5, 27.5, 'RECTANGLE', '#ffffff', colors.qrBorder, 0.45, 1.2, 50),
    { ...newElement('QR', 57.75, 21.75), z_index: 60 },
    text(6, 49.3, 28, 3.2, 'IdentifiKte', colors.footer, 2.4, '600', 'start', 70),
    text(36, 49.6, 15, 3, 'N.º', colors.footer, 1.9, '500', 'end', 71),
    dynamic(52, 49.6, 30.5, 3, 'card.card_number', colors.footer, 2.1, '700', 'end', 72),
  ];
  if (light) {
    elements.push(shape(6, 24.2, 12, 1, 'LINE', null, colors.accentBright, 0.45, 0, 25));
    elements.push(shape(74, 3.5, 7, 7, 'CIRCLE', null, '#ded4bf', 0.3, 0, 5));
  } else {
    elements.push(shape(6, 24.2, 12, 1, 'LINE', null, colors.accent, 0.45, 0, 25));
    elements.push(shape(76, 7, 5, 5, 'CIRCLE', null, '#164c3c', 0.3, 0, 5));
  }
  return {
    width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3,
    front: { background: { color: colors.background }, elements }, back: null,
  };
};

export const premiumLightCardLayout = () => premiumLayout('light');
export const premiumDarkCardLayout = () => premiumLayout('dark');
export const basicCardLayout = premiumDarkCardLayout;

export const resolveDynamicField = (field, data) => ({
  'organization.name': data?.organization?.name || '',
  'participant.full_name': data?.participant?.fullName || '',
  'card.card_number': data?.card?.cardNumber || '',
})[field] ?? '';
