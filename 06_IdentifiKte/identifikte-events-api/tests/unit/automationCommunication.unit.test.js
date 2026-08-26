import { describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { executeSendEmail } = require('../../src/services/automationActionExecutor');
const { scheduleCommunicationAutomations } = require('../../src/services/automationCommunicationScheduler');

describe('communication automations', () => {
  it('skips a payment reminder when payment was approved before execution', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{
      id: 'registration-1', event_id: 'event-1', organization_id: 'org-1', payment_status: 'paid',
      event_name: 'Evento', event_status: 'active', start_date: new Date(Date.now() + 3600000),
    }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await executeSendEmail({
      id: 'execution-1', organization_id: 'org-1', event_id: 'event-1',
      trigger_type: 'PAYMENT_PENDING_TOO_LONG', trigger_reference: 'registration:registration-1', action_type: 'SEND_EMAIL',
    });

    expect(result).toMatchObject({ status: 'skipped', code: 'PAYMENT_ALREADY_RESOLVED' });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('enqueues one idempotent pre-event email without calling the provider', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{
        id: 'registration-1', event_id: 'event-1', organization_id: 'org-1', email: 'person@example.com',
        payment_status: 'paid', qr_code: 'idk:v1:qr', event_name: 'Evento', event_status: 'active',
        start_date: new Date(Date.now() + 3600000), end_date: new Date(Date.now() + 7200000), location: {},
      }] })
      .mockResolvedValueOnce({ rows: [{ id: 'email-job-1' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await executeSendEmail({
      id: 'execution-1', organization_id: 'org-1', event_id: 'event-1',
      trigger_type: 'EVENT_STARTS_IN', trigger_reference: 'event:event-1:registration:registration-1:starts:24', action_type: 'SEND_EMAIL',
    });

    expect(result).toMatchObject({ status: 'queued', queuedCount: 1 });
    expect(query.mock.calls[1][0]).toContain('ON CONFLICT (organization_id, idempotency_key)');
    expect(query.mock.calls[1][1][7]).toBe('automation-email:execution-1:person@example.com:EVENT_STARTS_IN:registration-1');
  });

  it('keeps scheduling server-side and reuses durable execution uniqueness', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    vi.spyOn(db, 'withGlobalTransaction').mockImplementation(async (_options, callback) => callback({ query }));

    await scheduleCommunicationAutomations();

    expect(query).toHaveBeenCalledTimes(10);
    expect(query.mock.calls[0][0]).toContain("ex.trigger_type IN ('EVENT_STARTS_IN', 'EVENT_FINISHED')");
    expect(query.mock.calls[1][0]).toContain('ON CONFLICT (automation_rule_id, idempotency_key) DO NOTHING');
    expect(query.mock.calls[2][0]).toContain("r.payment_status = 'pending'");
    expect(query.mock.calls[3][0]).toContain("ar.trigger_type = 'EVENT_FINISHED'");
    expect(query.mock.calls[6][0]).toContain('automation_payment_events');
  });
});
