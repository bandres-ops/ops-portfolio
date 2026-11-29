import { describe, expect, it } from 'vitest';
const { buildEventReadiness, scannerEnabled } = require('../../src/services/readiness/buildEventReadiness');
const { inspectRegistration, reviewRegistrationData } = require('../../src/services/readiness/registrationDataReadiness');
const { normalizeRegistrationFormSchema, projectSchemaByMode, buildRegistrationFormValidationSchema } = require('../../src/services/registrationFormSchema');
const { getEvent } = require('../../src/repositories/readiness/eventReadinessRepository');
const fixture = () => ({ event: { id: 'event', name: 'Prueba' }, checkedAt: '2026-11-27T12:00:00Z',
  counters: { payments: { paid: 1, pending: 0, failed: 0, missing_qr: 0, reconciliation: 0 },
    emails: { eligible: 1, failed: 0, queued: 0, untracked: 0 }, otherEmails: { failed: 0, queued: 0 },
    cards: { issued: 0, missing: 1, inactive: 0, unprinted: 0 }, staff: [] },
  data: { incomplete: 0, nameMismatch: 0, reviewed: 1, truncated: false, samples: [] } });
describe('event readiness', () => {
  it('never certifies physical devices or optional cards without evidence', () => {
    const report = buildEventReadiness(fixture());
    expect(report.sections.map(section => section.id)).toEqual(['payments', 'emails', 'data', 'cards', 'team']);
    expect(report.sections[3].checks.find(check => check.id === 'cards.coverage').status).toBe('unverified');
    expect(report.sections[4].checks[2].status).toBe('unverified');
    expect(report.summary.status).toBe('attention');
  });
  it('prioritizes paid registrations missing a kit QR and keeps untracked email unknown', () => {
    const input = fixture(); input.counters.payments.missing_qr = 1; input.counters.emails.untracked = 1;
    const report = buildEventReadiness(input);
    expect(report.summary.status).toBe('blocked');
    expect(report.sections[1].checks[2].status).toBe('unverified');
  });
  it('requires an active account, assignment and effective scanner permission', () => {
    const row = { status: 'active', user_status: 'active', user_id: 'user', role: 'checker', permissions: { 'scanner.access': true } };
    expect(scannerEnabled(row)).toBe(true);
    expect(scannerEnabled({ ...row, user_status: 'disabled' })).toBe(false);
    expect(scannerEnabled({ ...row, permissions: { 'scanner.access': false } })).toBe(false);
  });
  it('respects explicit corrected card names and never exposes invalid field values', () => {
    const validator = buildRegistrationFormValidationSchema(projectSchemaByMode(normalizeRegistrationFormSchema(null), 'quick'));
    const row = { full_name: 'Ana', profile_name: 'Maria', email: 'secret-invalid-address', additional_data: {} };
    const result = inspectRegistration(row, validator, { document_number: 'Documento / DNI' });
    expect(result.nameMismatch).toBe(true); expect(result.fields).toContain('Documento / DNI');
    expect(JSON.stringify(result)).not.toContain(row.email);
    expect(inspectRegistration({ ...row, card_data: { _name_override: true } }, validator).nameMismatch).toBe(false);
  });
  it('fails closed when the event is not in the organization', async () => {
    const client = { query: async (_sql, values) => { expect(values).toEqual(['org', 'event']); return { rows: [] }; } };
    await expect(getEvent(client, 'org', 'event')).rejects.toMatchObject({ statusCode: 404 });
  });
  it('bounds batches and samples while labeling incomplete review', async () => {
    let sequence = 0;
    const client = { query: async (sql, values) => {
      expect(sql).toMatch(/^SELECT/); expect(values.slice(0, 2)).toEqual(['org', 'event']);
      return { rows: Array.from({ length: values[3] }, () => ({ id: String(++sequence), full_name: 'Persona', additional_data: {} })) };
    } };
    const result = await reviewRegistrationData(client, 'org', { id: 'event', registration_mode: 'quick' });
    expect(result.reviewed).toBe(10000); expect(result.samples).toHaveLength(20); expect(result.truncated).toBe(true);
  });
});
