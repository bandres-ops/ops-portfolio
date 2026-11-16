const { z } = require('zod');
const bounded = (max) => z.string().trim().max(max);
const participantCardDataSchema = z.object({
  full_name: bounded(200).min(1),
  document_number: bounded(40), emergency_contact_name: bounded(160), emergency_contact_phone: bounded(60), credential_role: bounded(40),
}).partial().strict().refine(value => Object.keys(value).length > 0, 'Ingresá al menos una corrección');
const cardSettingsSchema = z.object({
  display_name: bounded(160).default(''),
  contact_email: bounded(160).refine(value => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Correo no válido'),
  contact_phone: bounded(60), default_role: bounded(40).min(1), show_document: z.boolean(), show_emergency: z.boolean(),
  useful_phones: z.array(z.object({ label: bounded(60).min(1), number: bounded(40).min(1) }).strict()).max(8),
}).strict();
module.exports = { participantCardDataSchema, cardSettingsSchema };
