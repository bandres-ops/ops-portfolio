import { z } from 'zod';

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const base = {
  id: z.string().uuid(), type: z.string(), x_mm: z.number().min(0).max(300), y_mm: z.number().min(0).max(300),
  width_mm: z.number().min(1).max(300), height_mm: z.number().min(1).max(300), rotation_deg: z.number().min(-180).max(180),
  z_index: z.number().int().min(0).max(1000), visible: z.boolean(),
};
const styled = (type, data, style) => z.object({ ...base, type: z.literal(type), data, style }).strict();
const textStyle = z.object({ font_family: z.enum(['INTER', 'ARIAL', 'SANS', 'SERIF']), font_size_mm: z.number().min(1).max(20), font_weight: z.enum(['400', '500', '600', '700']), align: z.enum(['start', 'middle', 'end']), color, line_height: z.number().min(0.8).max(2), letter_spacing_mm: z.number().min(0).max(2).default(0) }).strict();
export const cardElementSchema = z.discriminatedUnion('type', [
  styled('TEXT', z.object({ content: z.string().max(200).refine((text) => !/(?:identifikte:)?idk:p1:[a-f0-9]{64}/i.test(text), 'No se permite guardar un payload p1') }).strict(), textStyle),
  styled('DYNAMIC_TEXT', z.object({ field: z.enum(['organization.name', 'participant.full_name', 'card.card_number']) }).strict(), textStyle),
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

const premiumBack = (colors, light) => ({
  background: { color: colors.background },
  elements: [
    shape(0, 0, 30, 13, 'CONTOUR_LINES', null, colors.linework, 0.16, 0, 1),
    shape(65, 1, 19, 12, 'DOT_GRID', colors.dots, null, 0, 0, 2),
    shape(0, 43, 85.6, 10.98, 'WAVE', light ? '#174d3e' : '#083a31', null, 0, 0, 3),
    shape(0, 48, 85.6, 5.98, 'WAVE', light ? '#0c4939' : '#0d624a', null, 0, 0, 4),
    // Tone-on-tone brand mark is part of the print artwork, not a competing logo block.
    shape(62, 15, 18, 22, 'IDENTIFIKTE_MARK', null, colors.watermark, 0, 0, 5),
    text(62, 39.2, 20, 3.1, 'identifikte', colors.watermark, 1.9, '600', 'middle', 6, 'INTER', 0.05),
    text(7, 7, 43, 3, 'CONTACTO', colors.label, 2, '600', 'start', 20, 'INTER', 0.34),
    text(7, 10.2, 44, 3.8, 'Contacto oficial', colors.ink, 2.7, '500', 'start', 21, 'SERIF'),
    shape(7, 16, 44, 1, 'LINE', null, colors.linework, 0.2, 0, 22),
    text(7, 19, 43, 3, 'EMERGENCIAS', colors.label, 2, '600', 'start', 23, 'INTER', 0.34),
    text(7, 22.2, 44, 3.8, 'Teléfono de emergencia', colors.ink, 2.7, '500', 'start', 24, 'SERIF'),
    shape(7, 28, 44, 1, 'LINE', null, colors.linework, 0.2, 0, 25),
    text(7, 31, 45, 3, 'PUNTO DE ENCUENTRO', colors.label, 2, '600', 'start', 26, 'INTER', 0.24),
    text(7, 34.2, 44, 3.8, 'Acceso principal', colors.ink, 2.7, '500', 'start', 27, 'SERIF'),
  ],
});

const premiumLayout = (variant = 'dark', orientation = 'LANDSCAPE') => {
  const light = variant === 'light';
  const colors = light
    ? { background: '#f4f0e6', ink: '#153d32', muted: '#66766e', label: '#75684e', watermark: '#e8e0d0', accent: '#0c4939', accentBright: '#b58d43', ring: '#b58d43', wave: '#0c4939', waveTop: '#153d32', qrBorder: '#173f34', panel: '#eee8d9', linework: '#d8cdb4', dots: '#b58d43', diagonal: '#9c783c' }
    : { background: '#10151c', ink: '#f4f3ee', muted: '#c2c8c9', label: '#94b7a9', watermark: '#1a2827', accent: '#10e7a0', accentBright: '#13c981', ring: '#10e7a0', wave: '#092d28', waveTop: '#0b5745', qrBorder: '#13d792', panel: '#151e27', linework: '#1b3a36', dots: '#18b981', diagonal: '#13c981' };
  const elements = [
    // The same engraved layout and fine ornamentation anchor both palettes.
    shape(0, 0, 34, 53.98, 'DIAGONAL_PANEL', colors.wave, null, 0, 0, 1),
    shape(0, 0, 27, 53.98, 'CONCENTRIC_ARCS', null, colors.linework, 0.18, 0, 2),
    shape(12.9, 0, 15, 53.98, 'DIAGONAL_LINE', null, colors.diagonal, 0.32, 0, 3),
    shape(55, 0.6, 29, 14.7, 'CONTOUR_LINES', null, colors.linework, 0.16, 0, 4),
    shape(63.5, 3.5, 19.5, 10.3, 'DOT_GRID', colors.dots, null, 0, 0, 5),
    shape(0, 42, 85.6, 11.98, 'WAVE', light ? '#174d3e' : '#083a31', null, 0, 0, 6),
    shape(0, 47, 85.6, 6.98, 'WAVE', light ? '#0c4939' : '#0d624a', null, 0, 0, 7),
    shape(3.5, 18.3, 18, 18, 'CIRCLE', colors.panel, colors.ring, 0.4, 0, 4),
    { ...newElement('IMAGE', 5, 19.8), width_mm: 15, height_mm: 15, z_index: 10, style: { fit: 'cover', frame_color: colors.accentBright, frame_background_color: colors.panel, frame_width_mm: 0.7 } },
    shape(38.5, 1.7, 8.6, 2.2, 'RECTANGLE', light ? '#1c2924' : '#04080d', null, 0, 1.1, 12),
    text(28, 11.5, 32, 4, 'ORGANIZACIÓN', colors.ink, 2.55, '500', 'start', 20, 'INTER', 0.42),
    shape(28, 15, 31, 1, 'LINE', null, colors.muted, 0.22, 0, 21),
    dynamic(28, 20.1, 33, 6.6, 'participant.full_name', colors.ink, 4.1, '500', 'start', 30, 'SERIF'),
    shape(28, 27.4, 24, 5.2, 'RECTANGLE', light ? colors.accent : null, colors.accentBright, 0.32, 2.3, 35),
    text(29.5, 29.1, 21, 3, 'PARTICIPANTE', light ? '#ffffff' : colors.ink, 2.15, '700', 'middle', 36, 'INTER', 0.27),
    text(28, 38.5, 10, 3.4, 'EVENTO', colors.ink, 2.25, '500', 'start', 40, 'INTER', 0.3),
    shape(38.5, 37.7, 21, 1, 'LINE', null, colors.muted, 0.2, 0, 41),
    shape(64.7, 16.6, 18.6, 18.6, 'RECTANGLE', '#ffffff', colors.qrBorder, 0.45, 1.2, 50),
    { ...newElement('QR', 66, 17.9), z_index: 60 },
    dynamic(5.2, 49.3, 15, 3.1, 'card.card_number', light ? '#ffffff' : '#d8e2df', 2.15, '500', 'start', 70),
    shape(68.8, 47.3, 2.8, 3.2, 'IDENTIFIKTE_MARK', null, light ? colors.accent : colors.accentBright, 0, 0, 71),
    text(72.4, 49.2, 12.7, 3.1, 'identifikte', light ? colors.ink : '#edf3f1', 1.8, '600', 'start', 72, 'INTER', 0),
    // A quiet lower engraving repeats the linework while keeping the copy clear.
    shape(61, 37.3, 23, 4.4, 'CONTOUR_LINES', null, colors.linework, 0.14, 0, 8),
  ];
  const layout = {
    width_mm: 85.6, height_mm: 53.98, orientation: 'LANDSCAPE', bleed_mm: 0, safe_margin_mm: 3,
    front: { background: { color: colors.background }, elements }, back: premiumBack(colors, light),
  };
  if (orientation === 'PORTRAIT') {
    layout.width_mm = 53.98; layout.height_mm = 85.6; layout.orientation = orientation;
    const frontBoxes = [
      [0, 0, 18, 85.6], [0, 0, 17, 85.6], [3, 0, 13, 85.6],
      [34, 1, 19, 16], [37, 4, 15, 10], [0, 74, 53.98, 11.6], [0, 80, 53.98, 5.6],
      [18.99, 5, 16, 16], [19.99, 6, 14, 14], [22.69, 1.7, 8.6, 2.2],
      [5, 24, 43.98, 4], [5, 28.5, 43.98, 1], [5, 32, 43.98, 7],
      [13.99, 42, 26, 5.2], [14.99, 43.2, 24, 3], [16, 50.5, 10, 3.4], [29, 50.5, 19.98, 1],
      [16.39, 55, 21.2, 21.2], [18.99, 57.6, 16, 16],
      [4, 80.7, 15, 3.1], [35, 79.5, 2.8, 3.2], [39, 80.7, 12.7, 3.1], [33, 70, 20, 4],
    ];
    const backBoxes = [
      [0, 0, 30, 10], [37, 1, 15, 9], [0, 74, 53.98, 11.6], [0, 80, 53.98, 5.6],
      [35, 53, 14, 18], [33, 71, 18, 3.1],
      [5, 12, 43.98, 3], [5, 16, 43.98, 4], [5, 23, 43.98, 1],
      [5, 29, 43.98, 3], [5, 33, 43.98, 4], [5, 40, 43.98, 1],
      [5, 46, 43.98, 3], [5, 50, 43.98, 4],
    ];
    for (const [face, boxes] of [[layout.front, frontBoxes], [layout.back, backBoxes]]) {
      face.elements = face.elements.map((element, index) => {
        const [x_mm, y_mm, width_mm, height_mm] = boxes[index];
        return { ...element, x_mm, y_mm, width_mm, height_mm };
      });
    }
    for (const index of [10, 12]) layout.front.elements[index].style.align = 'middle';
    layout.front.elements[12].style.font_size_mm = 3.4;
    layout.front.elements[14].style.letter_spacing_mm = 0.12;
  }
  return layout;
};
export const premiumLightCardLayout = (orientation) => premiumLayout('light', orientation);
export const premiumDarkCardLayout = (orientation) => premiumLayout('dark', orientation);
export const basicCardLayout = premiumDarkCardLayout;

export const resolveDynamicField = (field, data) => ({
  'organization.name': data?.organization?.name || '',
  'participant.full_name': data?.participant?.fullName || '',
  'card.card_number': data?.card?.cardNumber || '',
})[field] ?? '';
