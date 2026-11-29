import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/registrationQrCode', () => ({
  ensureRegistrationQrCode: vi.fn(async () => ({ qrCode: 'idk:v1:official', qrImageUrl: 'https://cdn.test/qr.png', qrKey: 'qr-codes/test.png' })),
}));
vi.mock('../../src/services/registrationEmail', () => ({
  queueRegistrationQrEmail: vi.fn(async () => undefined),
}));
vi.mock('../../src/services/financialLedgerService', () => ({
  recordManualPaymentApproval: vi.fn(async () => ({ created: true })),
}));

const { createManualRegistration, normalizeManualRegistrationInput } = await import('../../src/services/manualRegistrationService');
const { PERMISSIONS, ROLE_DEFAULT_PERMISSIONS, buildEventPermissions } = await import('../../src/middleware/auth');

const input = {
  fullName: '  Ana Pérez ',
  email: 'ANA@example.com',
  classification: 'PAID_MANUAL',
  paymentMethod: 'cash',
  reason: 'OTRO',
  amount: 1500,
};

describe('manual registration flow', () => {
  it('requires an explicit staff permission while owner/admin remain authorized by their event scope', () => {
    expect(ROLE_DEFAULT_PERMISSIONS.checker[PERMISSIONS.REGISTRATIONS_MANUAL_CREATE]).toBeUndefined();
    expect(buildEventPermissions({}, { [PERMISSIONS.REGISTRATIONS_MANUAL_CREATE]: true })[PERMISSIONS.REGISTRATIONS_MANUAL_CREATE]).toBe(true);
  });

  it('normalizes the actor-supplied participant data without changing payment semantics', () => {
    expect(normalizeManualRegistrationInput(input)).toMatchObject({ fullName: 'Ana Pérez', email: 'ana@example.com', amount: 1500 });
  });

  it('creates a paid manual registration, issues the official QR and commits auditable metadata', async () => {
    const queries = [];
    const client = {
      query: vi.fn(async (sql) => {
        queries.push(sql);
        if (sql === 'BEGIN' || sql === 'COMMIT') return { rows: [] };
        if (sql.includes('base_plan.plan_code')) return { rows: [{ base_plan_code: 'pro', base_limits: { marketplace_fee_percent: 5 } }] };
        if (sql.includes('INSERT INTO email_jobs')) return { rows: [{ id: 'email-job' }] };
        if (sql.includes('SELECT e.*')) return { rows: [{ id: 'event-1', organization_id: 'org-1', occupied_spots: 1, capacity: 10, settings: {} }] };
        if (sql.includes('INSERT INTO participant_identities')) return { rows: [{ id: 'identity-1' }] };
        if (sql.includes('INSERT INTO organization_participant_profiles')) return { rows: [{ id: 'profile-1', organization_id: 'org-1', participant_identity_id: 'identity-1' }] };
        if (sql.includes('INSERT INTO registrations_base')) return { rows: [{ id: 'registration-1', event_id: 'event-1', organization_id: 'org-1', participant_profile_id: 'profile-1', full_name: 'Ana Pérez', email: 'ana@example.com', payment_status: 'paid', buyer_total: 1500, ticket_price: 1500, identifikte_fee_amount: 75, identifikte_fee_percent: 5, registration_source: 'manual', payment_method: 'cash', manual_reason: 'OTRO' }] };
        return { rows: [] };
      }),
    };
    const result = await createManualRegistration({ client, eventId: 'event-1', organizationId: 'org-1', actorId: 'user-1', input, event: {} });
    expect(result.registration.qr_code).toMatch(/^idk:v1:/);
    expect(queries).toContain('BEGIN');
    expect(queries).toContain('COMMIT');
    expect(queries.some((sql) => String(sql).includes('INSERT INTO registrations_base'))).toBe(true);
    expect(result.participantProfile).toMatchObject({ id: 'profile-1', participant_identity_id: 'identity-1' });
    const params = client.query.mock.calls.find(([sql]) => sql.includes('INSERT INTO registrations_base'))[1];
    expect(params[6]).toBe(1500);
    expect(params.slice(15, 17)).toEqual([75, 5]);
    const ledger = client.query.mock.calls.find(([sql]) => sql.includes('INSERT INTO financial_ledger_entries'))[1];
    expect(ledger[11]).toBe(75);
    expect(ledger[13]).toBe('requested');
  });

  it('rolls back when capacity is exhausted', async () => {
    const client = { query: vi.fn(async (sql) => {
      if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [] };
      if (sql.includes('SELECT e.*')) return { rows: [{ id: 'event-1', organization_id: 'org-1', occupied_spots: 10, capacity: 10, settings: {} }] };
      return { rows: [] };
    }) };
    await expect(createManualRegistration({ client, eventId: 'event-1', organizationId: 'org-1', actorId: 'user-1', input, event: {} })).rejects.toMatchObject({ code: 'SOLD_OUT' });
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });
});
