const crypto = require('crypto');
const db = require('../config/database');
const { WEBHOOK_RECEIPT_DOMAINS } = require('./paymentContexts');

const ALLOWED_WEBHOOK_RECEIPT_DOMAINS = new Set(Object.values(WEBHOOK_RECEIPT_DOMAINS));

const STALE_PROCESSING_MS = 10 * 60 * 1000;

const payloadHash = (body) => crypto
  .createHash('sha256')
  .update(JSON.stringify(body || {}))
  .digest('hex');

const sanitizeError = (error) => String(error?.message || error || 'Webhook processing failed')
  .replace(/[\r\n\t]/g, ' ')
  .slice(0, 1000);

const claimWebhookReceipt = async ({
  provider,
  domain = WEBHOOK_RECEIPT_DOMAINS.ticketing,
  providerEventId,
  providerPaymentId = null,
  requestId,
  eventType = 'unknown',
  body,
}, { client = null } = {}) => {
  if (!provider || !providerEventId || !requestId) throw new Error('Webhook receipt identity is incomplete');
  if (!ALLOWED_WEBHOOK_RECEIPT_DOMAINS.has(domain)) {
    throw new Error(`Unsupported webhook receipt domain: ${domain}`);
  }
  const hash = payloadHash(body);

  const claim = async (executor) => {
    const inserted = await executor.query(
      `INSERT INTO provider_webhook_receipts
        (provider, domain, provider_event_id, provider_payment_id, request_id, event_type, payload_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT DO NOTHING
       RETURNING *`,
      [provider, String(domain), String(providerEventId), providerPaymentId ? String(providerPaymentId) : null, String(requestId), String(eventType).slice(0, 120), hash]
    );
    if (inserted.rows[0]) return { claimed: true, duplicate: false, receipt: inserted.rows[0] };

    const existing = await executor.query(
      `SELECT * FROM provider_webhook_receipts
       WHERE provider = $1 AND domain = $2 AND (
         request_id = $3 OR (provider_event_id = $4 AND payload_hash = $5)
       )
       ORDER BY received_at DESC
       LIMIT 1
       FOR UPDATE`,
      [provider, String(domain), String(requestId), String(providerEventId), hash]
    );
    const receipt = existing.rows[0];
    if (!receipt) throw new Error('Webhook receipt conflict could not be resolved');

    const isStale = receipt.processing_status === 'processing'
      && Date.now() - new Date(receipt.updated_at).getTime() > STALE_PROCESSING_MS;
    if (receipt.processing_status === 'failed' || isStale) {
      const retried = await executor.query(
        `UPDATE provider_webhook_receipts
         SET processing_status = 'processing', attempts = attempts + 1,
             last_error = NULL, processed_at = NULL, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [receipt.id]
      );
      return { claimed: true, duplicate: false, retried: true, receipt: retried.rows[0] };
    }

    return { claimed: false, duplicate: true, receipt };
  };

  return client ? claim(client) : db.withPublicTransaction(claim);
};

const finishWebhookReceipt = async (receiptId, status, error = null, { client = null } = {}) => {
  if (!receiptId) return;
  const update = (executor) => executor.query(
    `UPDATE provider_webhook_receipts
     SET processing_status = $2::varchar(20),
         processed_at = CASE WHEN $2::varchar(20) IN ('processed', 'ignored') THEN NOW() ELSE NULL END,
         last_error = $3,
         updated_at = NOW()
     WHERE id = $1`,
    [receiptId, status, error ? sanitizeError(error) : null]
  );

  if (client) return update(client);
  return db.withPublicTransaction(update);
};

module.exports = { STALE_PROCESSING_MS, payloadHash, sanitizeError, claimWebhookReceipt, finishWebhookReceipt };
