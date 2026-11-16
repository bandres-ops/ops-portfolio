import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
const require = createRequire(import.meta.url);
const { participantCardDataSchema, cardSettingsSchema } = require('../../src/validation/cardDataSchemas');
const { resolveCardPersonalData, defaultCardSettings } = require('../../../shared/cardData.cjs');
const { resolveDynamicField, getVisibleElements, getTextLayout } = require('../../../shared/cardLayoutGeometry.cjs');
describe('personal and institutional card data', () => {
  it('maps form aliases and never trusts a submitted credential role or unrelated medical fields', () => {
    const data = resolveCardPersonalData({}, [{ dni: '12345678', contacto_emergencia_nombre: 'Ana', contacto_emergencia_telefono: '555', credential_role: 'STAFF', medical_condition: 'secret' }]);
    expect(data).toEqual({ document_number: '12345678', emergency_contact_name: 'Ana', emergency_contact_phone: '555', credential_role: '' });
  });
  it('preserves explicit corrections, including clearing a field, and fills other values from linked forms', () => {
    expect(resolveCardPersonalData({ card_data: { document_number: '', credential_role: 'VOLUNTARIO' } }, [{ document_number: 'old', emergency_contact_name: 'Ana' }])).toMatchObject({ document_number: '', credential_role: 'VOLUNTARIO', emergency_contact_name: 'Ana' });
  });
  it('rejects QR and identity edits through the personal data endpoint and validates institutional inputs', () => {
    expect(participantCardDataSchema.safeParse({ document_number: '123' }).success).toBe(true);
    for (const input of [{ qr: 'fake' }, { participant_identity_id: 'fake' }, {}, { full_name: '' }]) expect(participantCardDataSchema.safeParse(input).success).toBe(false);
    expect(cardSettingsSchema.safeParse(defaultCardSettings).success).toBe(true);
    expect(cardSettingsSchema.safeParse({ ...defaultCardSettings, contact_email: 'invalid' }).success).toBe(false);
  });
  it('resolves institution and person fields separately and hides complete sensitive blocks', () => {
    const data = { organization: { branding: { card_settings: { contact_email: 'org@example.test', show_document: false, show_emergency: false } } }, participant: { document_number: '123', emergency_contact_name: 'Ana' } };
    expect(resolveDynamicField('organization.email', data)).toBe('org@example.test');
    expect(resolveDynamicField('participant.document_number', data)).toBe('');
    expect(getVisibleElements({ elements: [{ visible: true, visibility_rule: 'DOCUMENT' }, { visible: true, visibility_rule: 'EMERGENCY' }, { visible: true }] }, data)).toHaveLength(1);
  });
  it('wraps long names and institutional lines within the physical text box', () => {
    const element = { x_mm: 5, y_mm: 5, width_mm: 44, height_mm: 7, style: { align: 'middle', font_size_mm: 3.8, line_height: 1.2 } };
    const fitted = getTextLayout(element, 'Alexandra María de los Ángeles Rivera González');
    expect(fitted.lines.length * fitted.lineStep).toBeLessThanOrEqual(7.01);
    expect(fitted.fontSize).toBeLessThanOrEqual(3.8);
    expect(fitted.lines.join(' ')).toContain('González');
  });
});
