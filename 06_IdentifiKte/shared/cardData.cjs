'use strict';
const cardFieldLabels = Object.freeze({
  'organization.name': 'Nombre de la organización',
  'organization.email': 'Mail de la organización',
  'organization.phone': 'Teléfono de la organización',
  'organization.useful_phones': 'Teléfonos útiles',
  'participant.full_name': 'Nombre y apellido',
  'participant.document_number': 'Documento / DNI',
  'participant.emergency_contact': 'Nombre y teléfono de emergencia',
  'participant.emergency_contact_name': 'Nombre del contacto de emergencia',
  'participant.emergency_contact_phone': 'Teléfono del contacto de emergencia',
  'participant.credential_role': 'Rol de la credencial',
  'card.card_number': 'Número de carnet',
});
const defaultCardSettings = Object.freeze({
  display_name: '', contact_email: '', contact_phone: '', default_role: 'PARTICIPANTE',
  show_document: true, show_emergency: true,
  useful_phones: [{ label: 'Policía', number: '911' }, { label: 'SAME', number: '107' }, { label: 'Bomberos', number: '100' }],
});
const text = (value, maximum = 160) => ['string', 'number'].includes(typeof value) ? String(value).trim().slice(0, maximum) : '';
const extractCardPersonalData = (input = {}) => ({
  document_number: text(input.document_number || input.dni || input.dni_participante, 40),
  emergency_contact_name: text(input.emergency_contact_name || input.contacto_emergencia_nombre || input.emergencyContactName || input.emergency_contact?.name),
  emergency_contact_phone: text(input.emergency_contact_phone || input.contacto_emergencia_telefono || input.emergencyContactPhone || input.emergency_contact?.phone, 60),
});
const resolveCardPersonalData = (profile = {}, registrations = []) => {
  const values = { document_number: '', emergency_contact_name: '', emergency_contact_phone: '' };
  for (const registration of registrations) {
    const extracted = extractCardPersonalData(registration.additional_data || registration);
    for (const key of Object.keys(values)) if (!values[key] && extracted[key]) values[key] = extracted[key];
  }
  // Explicit administrator corrections take precedence, including intentional blanks.
  for (const key of Object.keys(values)) if (Object.hasOwn(profile.card_data || {}, key)) values[key] = text(profile.card_data[key]);
  return { ...values, credential_role: text(profile.card_data?.credential_role, 40) };
};
const resolveCardSettings = (branding = {}) => ({ ...defaultCardSettings, ...(branding.card_settings || {}) });
module.exports = { cardFieldLabels, defaultCardSettings, extractCardPersonalData, resolveCardPersonalData, resolveCardSettings };
