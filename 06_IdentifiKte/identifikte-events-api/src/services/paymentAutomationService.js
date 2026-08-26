const db = require('../config/database');
const { emitAutomationTrigger } = require('./automationTriggerService');
const { logger } = require('../config/logger');

const PAYMENT_TRANSITIONS = Object.freeze({ REFUND: 'REFUND', CHARGEBACK: 'CHARGEBACK' });

const paymentReference = ({ paymentEventId, registrationId, paymentId, transitionType, amount, occurredAt }) => JSON.stringify({
  kind: 'payment', paymentEventId, registrationId, paymentId, transitionType, amount, occurredAt,
});

// The outbox row is written from the same CORE transaction as the payment
// transition. A savepoint keeps a notification/outbox schema problem from
// rolling back the financial state or QR invalidation.
const recordPaymentAutomationEvent = async ({ client, organizationId, eventId, registrationId, paymentId, transitionType, amount, occurredAt = new Date(), metadata = {} }) => {
  if (!client || ![PAYMENT_TRANSITIONS.REFUND, PAYMENT_TRANSITIONS.CHARGEBACK].includes(transitionType)) return null;
  const occurrenceKey = `payment:${paymentId}:${transitionType}`;
  try {
    await client.query('SAVEPOINT automation_payment_event');
    const result = await client.query(`
      INSERT INTO automation_payment_events
        (organization_id, event_id, registration_id, payment_id, transition_type, occurrence_key, amount, occurred_at, metadata)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
      ON CONFLICT (organization_id, occurrence_key) DO NOTHING
      RETURNING id`, [organizationId, eventId, registrationId, String(paymentId), transitionType, occurrenceKey, amount ?? null, occurredAt, JSON.stringify(metadata)]);
    await client.query('RELEASE SAVEPOINT automation_payment_event');
    return result.rows[0]?.id || null;
  } catch (error) {
    try { await client.query('ROLLBACK TO SAVEPOINT automation_payment_event'); } catch { /* preserve CORE result */ }
    try { await client.query('RELEASE SAVEPOINT automation_payment_event'); } catch { /* preserve CORE result */ }
    logger.error({ err: error, organizationId, eventId, registrationId, transitionType }, 'Payment automation outbox write failed');
    return null;
  }
};

const claimPaymentAutomationEvents = async (limit = 100) => db.withGlobalTransaction(
  { actor: { type: 'worker', name: 'automation-payment-reconciliation' }, reason: 'claim-payment-automation-events' },
  async (client) => {
    const result = await client.query(`
      WITH claimable AS (
        SELECT id
          FROM automation_payment_events
         WHERE processed_at IS NULL
           AND (processing_at IS NULL OR processing_at < NOW() - INTERVAL '15 minutes')
         ORDER BY occurred_at ASC
         LIMIT $1
         FOR UPDATE SKIP LOCKED
      )
      UPDATE automation_payment_events e
         SET processing_at = NOW(), attempts = attempts + 1
        FROM claimable c
       WHERE e.id = c.id
      RETURNING e.*`, [limit]);
    return result.rows;
  }
);

const markPaymentAutomationEvent = async (row, processed) => db.withTenantTransaction(row.organization_id, (client) => client.query(`
  UPDATE automation_payment_events
     SET processed_at = CASE WHEN $2 THEN NOW() ELSE NULL END,
         processing_at = NULL
   WHERE id = $1`, [row.id, processed]));

const reconcilePaymentAutomations = async () => {
  const events = await claimPaymentAutomationEvents();
  const results = [];
  for (const row of events) {
    try {
      const executions = await emitAutomationTrigger({
        organizationId: row.organization_id,
        eventId: row.event_id,
        triggerType: 'REFUND_OR_CHARGEBACK',
        triggerReference: paymentReference({
          paymentEventId: row.id,
          registrationId: row.registration_id,
          paymentId: row.payment_id,
          transitionType: row.transition_type,
          amount: row.amount,
          occurredAt: row.occurred_at,
        }),
        scheduledFor: row.occurred_at,
      });
      await markPaymentAutomationEvent(row, true);
      results.push(...executions);
    } catch (error) {
      await markPaymentAutomationEvent(row, false).catch(() => {});
      logger.error({ err: error, paymentEventId: row.id, organizationId: row.organization_id, eventId: row.event_id, transitionType: row.transition_type }, 'Payment automation reconciliation failed');
    }
  }
  return results;
};

module.exports = { PAYMENT_TRANSITIONS, recordPaymentAutomationEvent, reconcilePaymentAutomations };
