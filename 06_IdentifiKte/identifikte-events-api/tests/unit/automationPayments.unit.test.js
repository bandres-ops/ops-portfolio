import { afterEach, describe, expect, it, vi } from 'vitest';

const db = require('../../src/config/database');
const { ACTIONS, STATUS, TRIGGERS } = require('../../src/services/automationRegistry');
const { executeSendEmail, executePaymentAlert } = require('../../src/services/automationActionExecutor');
const { buildRefundOrChargeback } = require('../../src/services/automationCommunicationEmail');
const { recordPaymentAutomationEvent } = require('../../src/services/paymentAutomationService');

describe('payment automations', () => {
  afterEach(() => vi.restoreAllMocks());

  it('activates refund/chargeback with only implemented actions', () => {
    expect(TRIGGERS.REFUND_OR_CHARGEBACK.status).toBe(STATUS.ACTIVE);
    expect(TRIGGERS.REFUND_OR_CHARGEBACK.supportedActions).toEqual(['SEND_EMAIL', 'CREATE_INTERNAL_ALERT', 'NOTIFY_ADMINS']);
    expect(ACTIONS.NOTIFY_COORDINATORS.status).toBe(STATUS.PLANNED);
  });

  it('queues one attendee email with a distinct chargeback template', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'registration-1', event_id: 'event-1', organization_id: 'org-1', email: 'person@example.com', full_name: 'Persona', payment_status: 'charged_back', buyer_total: 1200, event_name: 'Evento', event_status: 'cancelled' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'email-job-1' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await executeSendEmail({
      id: 'execution-1', organization_id: 'org-1', event_id: 'event-1', trigger_type: 'REFUND_OR_CHARGEBACK', action_type: 'SEND_EMAIL',
      trigger_reference: JSON.stringify({ kind: 'payment', paymentEventId: 'payment-event-1', registrationId: 'registration-1', paymentId: 'payment-1', transitionType: 'CHARGEBACK', amount: 1200 }),
    });

    expect(result).toMatchObject({ status: 'queued', queuedCount: 1 });
    expect(query.mock.calls[1][1][2]).toContain('REFUND_OR_CHARGEBACK');
    expect(buildRefundOrChargeback({ registration: { full_name: 'Persona', buyer_total: 1200 }, event: { name: 'Evento' }, transitionType: 'CHARGEBACK', amount: 1200 }).subject).toContain('revertido');
  });

  it('creates an idempotent admin alert for a refund', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ id: 'registration-1', event_id: 'event-1', organization_id: 'org-1', email: 'person@example.com', full_name: 'Persona', payment_status: 'refunded', buyer_total: 1200, event_name: 'Evento', event_status: 'finished' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'alert-1' }] });
    vi.spyOn(db, 'withTenantTransaction').mockImplementation(async (_org, callback) => callback({ query }));

    const result = await executePaymentAlert({
      id: 'execution-1', organization_id: 'org-1', event_id: 'event-1', trigger_type: 'REFUND_OR_CHARGEBACK', action_type: 'NOTIFY_ADMINS',
      trigger_reference: JSON.stringify({ kind: 'payment', paymentEventId: 'payment-event-1', registrationId: 'registration-1', paymentId: 'payment-1', transitionType: 'REFUND', amount: 1200 }),
    });

    expect(result).toMatchObject({ status: 'queued', alertCreated: true });
    expect(query.mock.calls[1][0]).toContain('ON CONFLICT (organization_id, idempotency_key) DO NOTHING');
    expect(JSON.stringify(query.mock.calls[1][1])).not.toContain('card');
  });

  it('records one durable payment occurrence with a provider-stable key', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'payment-event-1' }] })
      .mockResolvedValueOnce({ rows: [] });
    const id = await recordPaymentAutomationEvent({ client: { query }, organizationId: 'org-1', eventId: 'event-1', registrationId: 'registration-1', paymentId: 'payment-1', transitionType: 'REFUND', amount: 1200 });

    expect(id).toBe('payment-event-1');
    expect(query.mock.calls[1][0]).toContain('ON CONFLICT (organization_id, occurrence_key) DO NOTHING');
    expect(query.mock.calls[1][1][5]).toBe('payment:payment-1:REFUND');
  });
});
