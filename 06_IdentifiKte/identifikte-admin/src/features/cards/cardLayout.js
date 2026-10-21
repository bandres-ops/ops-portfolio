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
  styled('SHAPE', z.object({ shape: z.enum(['RECTANGLE', 'LINE', 'CIRCLE']) }).strict(), z.object({ fill: color.nullable(), stroke: color.nullable(), stroke_width_mm: z.number().min(0).max(5) }).strict()),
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
  return { ...common, data: { shape: 'RECTANGLE' }, style: { fill: '#ffffff', stroke: '#17202a', stroke_width_mm: 0.3 } };
};

export const basicCardLayout = () => ({
  width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3,
  front: { background: { color: '#10201f' }, elements: [
    { ...newElement('SHAPE', 0, 0), width_mm: 2.2, height_mm: 53.98, z_index: 1, data: { shape: 'RECTANGLE' }, style: { fill: '#00e887', stroke: null, stroke_width_mm: 0 } },
    { ...newElement('IMAGE', 7, 7), width_mm: 16, height_mm: 16, z_index: 10 },
    { ...newElement('DYNAMIC_TEXT', 27, 8), width_mm: 48, height_mm: 5, z_index: 20, data: { field: 'organization.name' }, style: { font_family: 'INTER', font_size_mm: 2.8, font_weight: '500', align: 'start', color: '#a9c1b9', line_height: 1.2 } },
    { ...newElement('DYNAMIC_TEXT', 7, 29), width_mm: 48, height_mm: 9, z_index: 30, style: { font_family: 'INTER', font_size_mm: 5.2, font_weight: '700', align: 'start', color: '#ffffff', line_height: 1.2 } },
    { ...newElement('DYNAMIC_TEXT', 7, 39), width_mm: 48, height_mm: 5, z_index: 40, data: { field: 'card.card_number' }, style: { font_family: 'INTER', font_size_mm: 2.8, font_weight: '500', align: 'start', color: '#00e887', line_height: 1.2 } },
    { ...newElement('SHAPE', 7, 47), width_mm: 13, height_mm: 1, z_index: 50, data: { shape: 'LINE' }, style: { fill: null, stroke: '#47645c', stroke_width_mm: 0.35 } },
    { ...newElement('TEXT', 7, 50), width_mm: 50, height_mm: 2.5, z_index: 60, data: { content: 'IDENTIFICACIÓN DE PARTICIPANTE' }, style: { font_family: 'INTER', font_size_mm: 1.8, font_weight: '500', align: 'start', color: '#a9c1b9', line_height: 1.2 } },
    newElement('QR', 58, 16),
  ] }, back: null,
});

export const resolveDynamicField = (field, data) => ({
  'organization.name': data?.organization?.name || '',
  'participant.full_name': data?.participant?.fullName || '',
  'card.card_number': data?.card?.cardNumber || '',
})[field] ?? '';
