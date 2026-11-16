const { artworkShapes } = require('../../../shared/cardArtwork.cjs');
const { cardFieldLabels } = require('../../../shared/cardData.cjs');
const { z } = require('zod');

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const fontFamily = z.enum(['INTER', 'ARIAL', 'SANS', 'SERIF']);
const cardDecorationShapes = Object.freeze([
  'RECTANGLE', 'LINE', 'CIRCLE', 'WAVE', 'RINGS', 'IDENTIFIKTE_MARK', 'DIAGONAL_PANEL',
  'DIAGONAL_LINE', 'DOT_GRID', 'CONTOUR_LINES', 'CONCENTRIC_ARCS', ...artworkShapes,
]);
const base = {
  visibility_rule: z.enum(['DOCUMENT', 'EMERGENCY']).optional(),
  id: z.string().uuid(), type: z.string(),
  x_mm: z.number().min(0).max(300), y_mm: z.number().min(0).max(300),
  width_mm: z.number().min(1).max(300), height_mm: z.number().min(1).max(300),
  rotation_deg: z.number().min(-180).max(180).default(0), z_index: z.number().int().min(0).max(1000).default(0),
  visible: z.boolean().default(true),
};
const element = (type, data) => z.object({ ...base, type: z.literal(type), style: z.record(z.unknown()).default({}), data }).strict();
const textStyle = z.object({
  font_family: fontFamily.default('INTER'), font_size_mm: z.number().min(1).max(20).default(4),
  font_weight: z.enum(['400', '500', '600', '700']).default('400'),
  align: z.enum(['start', 'middle', 'end']).default('start'), color: color.default('#17202a'),
  line_height: z.number().min(0.8).max(2).default(1.2), letter_spacing_mm: z.number().min(0).max(2).default(0),
}).strict();
const cardElementSchema = z.discriminatedUnion('type', [
  element('TEXT', z.object({ content: z.string().max(200).default('Texto').refine((text) => !/(?:identifikte:)?idk:p1:[a-f0-9]{64}/i.test(text), 'No se permite guardar un payload p1 en una plantilla') }).strict()).extend({ style: textStyle }),
  element('DYNAMIC_TEXT', z.object({ field: z.enum(Object.keys(cardFieldLabels)), role_label: z.string().max(40).optional() }).strict()).extend({ style: textStyle }),
  element('IMAGE', z.object({ source: z.literal('organization.logo') }).strict()).extend({ style: z.object({
    fit: z.enum(['contain', 'cover']).default('cover'),
    frame_color: color.default('#00a86b'),
    frame_background_color: color.default('#ffffff'),
    frame_width_mm: z.number().min(0).max(3).default(0.8),
  }).strict() }),
  element('QR', z.object({ field: z.literal('credential.qr') }).strict()).extend({ style: z.object({}).strict() })
    .refine((value) => value.width_mm === value.height_mm && value.width_mm >= 16 && value.rotation_deg === 0, { message: 'QR requiere 16 mm mínimo, proporción 1:1 y rotación 0' }),
  element('SHAPE', z.object({ shape: z.enum(cardDecorationShapes) }).strict()).extend({
    style: z.object({ font_size_mm: z.number().min(1).max(8).optional(), text_color: color.optional(), fill: color.nullable().default(null), stroke: color.nullable().default('#17202a'), stroke_width_mm: z.number().min(0).max(5).default(0.2), corner_radius_mm: z.number().min(0).max(20).default(0) }).strict(),
  }),
]);
const sideSchema = z.object({ background: z.object({ color }).strict(), elements: z.array(cardElementSchema).max(100) }).strict();
const cardTemplateLayoutSchema = z.object({
  width_mm: z.number().min(30).max(300), height_mm: z.number().min(30).max(300),
  orientation: z.enum(['LANDSCAPE', 'PORTRAIT']), bleed_mm: z.number().min(0).max(10).default(0),
  safe_margin_mm: z.number().min(0).max(30).default(3), front: sideSchema, back: sideSchema.nullable().default(null),
}).strict().superRefine((layout, ctx) => {
  if (layout.width_mm === layout.height_mm || (layout.orientation === 'LANDSCAPE' && layout.width_mm <= layout.height_mm)
    || (layout.orientation === 'PORTRAIT' && layout.width_mm >= layout.height_mm)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['orientation'], message: 'La orientación debe coincidir con width_mm y height_mm' });
  }
  if (layout.safe_margin_mm * 2 >= Math.min(layout.width_mm, layout.height_mm)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['safe_margin_mm'], message: 'El margen seguro excede el área útil' });
  }
  for (const [sideName, side] of [['front', layout.front], ['back', layout.back]].filter(([, value]) => value)) {
    for (const item of side.elements) {
      if (item.x_mm + item.width_mm > layout.width_mm + 1 || item.y_mm + item.height_mm > layout.height_mm + 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [sideName, 'elements'], message: 'Elemento fuera de los límites del carnet' });
      }
    }
  }
});

module.exports = {
  cardDecorationShapes,
  cardTemplateLayoutSchema,
  cardTemplateCreateSchema: z.object({ name: z.string().trim().min(1).max(120), layout: cardTemplateLayoutSchema }).strict(),
  cardTemplateUpdateSchema: z.object({ name: z.string().trim().min(1).max(120).optional(), layout: cardTemplateLayoutSchema }).strict(),
  cardTemplateIdSchema: z.object({ templateId: z.string().uuid() }).strict(),
  cardTemplateVersionParamsSchema: z.object({ templateId: z.string().uuid(), versionId: z.string().uuid() }).strict(),
};
