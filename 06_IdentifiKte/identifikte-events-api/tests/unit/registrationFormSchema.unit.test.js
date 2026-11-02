import { describe, expect, it } from 'vitest';
const { validateRegistrationSubmission, normalizeRegistrationFormSchema, makePublicRegistrationAccountNeutral } = require('../../src/services/registrationFormSchema');

describe('registration form persistence', () => {
  it('uses the same password-optional schema regardless of attendee existence', () => {
    const configured = { fields: [
      { key: 'full_name', label: 'Nombre', type: 'text', required: true },
      { key: 'email', label: 'Email', type: 'text', required: true },
      { key: 'password', label: 'Contraseña', type: 'password', required: true },
    ] };
    const publicSchema = makePublicRegistrationAccountNeutral(configured);
    expect(publicSchema.fields.find((field) => field.key === 'password')?.required).toBe(false);
    expect(() => validateRegistrationSubmission(publicSchema, {
      full_name: 'Cuenta neutral', email: 'unknown@example.test', phone: '+5491112345678',
    })).not.toThrow();
  });
  it('does not resurrect removed optional system fields and accepts new registrations without them', () => {
    const inputSchema = { version: 2, sections: [{ id: 's1', fields: [
      { id: 'name', key: 'full_name', type: 'text', required: true },
      { id: 'email', key: 'email', type: 'text', required: true },
      { id: 'phone', key: 'phone', type: 'text', required: true },
    ] }] };
    const normalized = normalizeRegistrationFormSchema(inputSchema);
    expect(normalized.fields.map((field) => field.key)).toEqual(['full_name', 'email', 'phone']);
    const result = validateRegistrationSubmission(normalized, { full_name: 'Ana Pérez', email: 'ana@example.com', phone: '+54911' });
    expect(result.additionalData).toEqual({});
  });

  it('keeps a submitted document number in additional_data for the registration insert', () => {
    const schema = {
      fields: [
        { key: 'full_name', label: 'Nombre', type: 'text', required: true },
        { key: 'email', label: 'Email', type: 'text', required: true },
        { key: 'phone', label: 'Teléfono', type: 'text', required: true },
        { key: 'ticket_type', label: 'Entrada', type: 'text', required: true },
        { key: 'document_number', label: 'Documento / DNI', type: 'text', required: true },
        { key: 'emergency_contact_name', label: 'Contacto de emergencia', type: 'text', required: false, system: true },
        { key: 'emergency_contact_phone', label: 'Teléfono de emergencia', type: 'text', required: false, system: true },
        { key: 'medical_allergies', label: 'Alergias', type: 'text', required: false, system: true },
        { key: 'medical_medication', label: 'Medicación', type: 'text', required: false, system: true },
        { key: 'medical_condition', label: 'Condición médica', type: 'text', required: false, system: true },
      ],
    };

    const result = validateRegistrationSubmission(schema, {
      full_name: 'Ana Pérez',
      email: 'ana@example.com',
      phone: '+54911',
      ticket_type: 'General',
      additional_data: { document_number: '12345678' },
    });

    expect(result.additionalData).toEqual({ document_number: '12345678' });
  });
});
