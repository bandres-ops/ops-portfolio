const axios = require('axios');
const crypto = require('crypto');
const dns = require('dns');
const ipaddr = require('ipaddr.js');
const db = require('../config/database');
const { logger } = require('../config/logger');
const { serializeOperationalEvent } = require('./outboundWebhookRegistry');
const { hasFeature } = require('./billing/featureEntitlementService');
const { AppError } = require('../middleware/errorHandler');

const DELIVERY_STATUS = Object.freeze({ PENDING: 'PENDING', DELIVERED: 'DELIVERED', FAILED: 'FAILED', RETRYING: 'RETRYING', DEAD: 'DEAD' });
const RETRY_DELAYS_MS = Object.freeze([0, 60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000, 6 * 60 * 60_000]);
const MAX_ATTEMPTS = RETRY_DELAYS_MS.length;
const DEFAULT_BATCH_SIZE = 50;
const LEASE_MS = 60_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_EXCERPT = 4096;
const SIGNATURE_HEADER = 'x-identifikte-signature';
const DELIVERY_HEADER = 'x-identifikte-delivery';
const TIMESTAMP_HEADER = 'x-identifikte-timestamp';
const MAX_CLOCK_SKEW_SECONDS = 300;

const EXECUTION_BLOCK_MESSAGES = Object.freeze({
  ENTITLEMENT_LOST: 'La organización ya no tiene habilitados los webhooks salientes.',
  ORGANIZATION_INACTIVE: 'La organización no puede ejecutar webhooks salientes en este momento.',
  ENDPOINT_DISABLED: 'El webhook está desactivado o ya no existe.',
});

const ssrfBlocked = (message = 'Webhook destination is not allowed') => {
  const error = new Error(message);
  error.code = 'SSRF_BLOCKED';
  return error;
};

const normalizeIpLiteral = (address) => {
  const raw = String(address || '').trim();
  const hasOpeningBracket = raw.startsWith('[');
  const hasClosingBracket = raw.endsWith(']');
  if (hasOpeningBracket !== hasClosingBracket || raw.includes('%')) return null;
  const unwrapped = hasOpeningBracket ? raw.slice(1, -1) : raw;
  if (!ipaddr.isValid(unwrapped)) return null;
  return ipaddr.parse(unwrapped);
};

const embeddedIpv4 = (address) => {
  if (address.kind() !== 'ipv6') return null;
  if (address.isIPv4MappedAddress()) return address.toIPv4Address();
  if (!['rfc6052', 'rfc6145'].includes(address.range())) return null;
  return new ipaddr.IPv4(address.toByteArray().slice(-4));
};

const isDisallowedParsedAddress = (address) => {
  const embedded = embeddedIpv4(address);
  if (embedded) return embedded.range() !== 'unicast';
  return address.range() !== 'unicast';
};

const isPrivateAddress = (address) => {
  const parsed = normalizeIpLiteral(address);
  return parsed ? isDisallowedParsedAddress(parsed) : false;
};

const normalizeHostname = (hostname) => {
  const raw = String(hostname || '').trim().toLowerCase();
  if (!raw || raw.includes('%')) throw ssrfBlocked('Webhook destination hostname is invalid');
  const hasOpeningBracket = raw.startsWith('[');
  const hasClosingBracket = raw.endsWith(']');
  if (hasOpeningBracket !== hasClosingBracket) throw ssrfBlocked('Webhook destination hostname is ambiguous');
  return (hasOpeningBracket ? raw.slice(1, -1) : raw).replace(/\.$/, '');
};

const assertAllowedWebhookUrl = (value) => {
  let parsedUrl;
  try {
    parsedUrl = new URL(value);
  } catch {
    throw ssrfBlocked('Webhook destination URL is invalid');
  }
  const hostname = normalizeHostname(parsedUrl.hostname);
  if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password
      || hostname === 'localhost' || hostname.endsWith('.localhost')
      || hostname === 'localhost.localdomain' || hostname.endsWith('.localdomain')) {
    throw ssrfBlocked();
  }
  const literal = normalizeIpLiteral(hostname);
  if (literal && isDisallowedParsedAddress(literal)) throw ssrfBlocked();
  return { parsedUrl, hostname, normalizedAddress: literal?.toString() || null };
};

const safeDnsLookup = (hostname, options, callback) => {
  let normalizedHostname;
  try {
    normalizedHostname = normalizeHostname(hostname);
    const literal = normalizeIpLiteral(normalizedHostname);
    if (literal) {
      if (isDisallowedParsedAddress(literal)) return callback(ssrfBlocked('Webhook destination resolves to a non-public address'));
      return callback(null, literal.toString(), literal.kind() === 'ipv4' ? 4 : 6);
    }
  } catch (error) {
    return callback(error);
  }
  dns.lookup(normalizedHostname, { all: true, family: options?.family || 0 }, (error, addresses) => {
    if (error) return callback(error);
    if (!Array.isArray(addresses) || !addresses.length) return callback(ssrfBlocked('Webhook destination did not resolve'));
    let normalized;
    try {
      normalized = addresses.map((entry) => {
        const parsed = normalizeIpLiteral(entry.address);
        if (!parsed) throw ssrfBlocked('Webhook destination resolved to an invalid address');
        return { address: parsed.toString(), family: parsed.kind() === 'ipv4' ? 4 : 6, blocked: isDisallowedParsedAddress(parsed) };
      });
    } catch (normalizationError) {
      return callback(normalizationError);
    }
    // Mixed public/private answers are ambiguous and must fail closed. The
    // selected address is the exact address handed to the HTTP socket.
    if (normalized.some((entry) => entry.blocked)) return callback(ssrfBlocked('Webhook destination resolves to a non-public address'));
    return callback(null, normalized[0].address, normalized[0].family);
  });
};

const buildSignature = ({ secret, timestamp, deliveryId, body }) => {
  const digest = crypto.createHmac('sha256', secret).update(`${timestamp}.${deliveryId}.${body}`, 'utf8').digest('hex');
  return `t=${timestamp},v1=${digest}`;
};

const safeResponseExcerpt = (response) => {
  const contentType = String(response?.headers?.['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('text/') && !contentType.includes('application/json')) return null;
  const value = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
  return value ? value.slice(0, MAX_RESPONSE_EXCERPT) : null;
};

const classifyFailure = (error) => {
  const status = error?.response?.status;
  if (status === 408 || status === 429 || status >= 500) return { retryable: true, code: status === 429 ? 'HTTP_429' : `HTTP_${status || 500}` };
  if (status) return { retryable: false, code: `HTTP_${status}` };
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') return { retryable: true, code: 'TIMEOUT' };
  if (['ECONNRESET', 'ENETUNREACH', 'EAI_AGAIN', 'ECONNREFUSED'].includes(error?.code)) return { retryable: true, code: error.code === 'EAI_AGAIN' ? 'DNS_ERROR' : 'CONNECTION_ERROR' };
  return { retryable: false, code: 'REQUEST_ERROR' };
};

const retryAfterMs = (response) => {
  const value = Number(response?.headers?.['retry-after']);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.min(value * 1000, RETRY_DELAYS_MS[MAX_ATTEMPTS - 1]);
};

const getExecutionBlock = async ({ organizationId, endpointId, client = db }) => {
  const organization = await client.query('SELECT status FROM organizations WHERE id = $1 LIMIT 1', [organizationId]);
  const organizationStatus = organization.rows[0]?.status;
  if (!organization.rows[0] || (organizationStatus && String(organizationStatus).toLowerCase() !== 'active')) {
    return { code: 'ORGANIZATION_INACTIVE', message: EXECUTION_BLOCK_MESSAGES.ORGANIZATION_INACTIVE };
  }

  if (!(await hasFeature(organizationId, null, 'OUTBOUND_WEBHOOKS', client))) {
    return { code: 'ENTITLEMENT_LOST', message: EXECUTION_BLOCK_MESSAGES.ENTITLEMENT_LOST };
  }

  const endpoint = await client.query(
    'SELECT enabled FROM webhook_endpoints WHERE organization_id = $1 AND id = $2 LIMIT 1',
    [organizationId, endpointId]
  );
  if (!endpoint.rows[0]?.enabled) {
    return { code: 'ENDPOINT_DISABLED', message: EXECUTION_BLOCK_MESSAGES.ENDPOINT_DISABLED };
  }
  return null;
};

const assertExecutionAllowed = async ({ organizationId, endpointId, client = db }) => {
  const blocked = await getExecutionBlock({ organizationId, endpointId, client });
  if (!blocked) return true;
  const statusCode = blocked.code === 'ENDPOINT_DISABLED' ? 409 : 403;
  throw new AppError(blocked.message, statusCode, blocked.code);
};

const createDeliveriesForEvent = async ({ organizationId, webhookEventId, client = db }) => {
  const result = await client.query(`
    INSERT INTO webhook_deliveries (
      organization_id, webhook_event_id, webhook_endpoint_id, event_type,
      payload_version, payload, target_url, secret_encrypted_snapshot
    )
    SELECT e.organization_id, e.id, endpoint.id, e.event_type,
           e.payload_version, e.payload, endpoint.url, endpoint.secret_encrypted
    FROM outbound_webhook_events e
    JOIN webhook_endpoint_events subscription
      ON subscription.organization_id = e.organization_id AND subscription.event_type = e.event_type
    JOIN webhook_endpoints endpoint
      ON endpoint.id = subscription.webhook_endpoint_id
     AND endpoint.organization_id = e.organization_id
     AND endpoint.enabled = TRUE
    WHERE e.organization_id = $1 AND e.id = $2
    ON CONFLICT (webhook_event_id, webhook_endpoint_id) DO NOTHING
    RETURNING id
  `, [organizationId, webhookEventId]);
  return result.rows;
};

// Reconciliation is deliberately bounded and idempotent. It lets a worker
// recover events committed before a process crash without coupling domain
// transactions to outbound HTTP.
const reconcileOperationalEvents = async ({ organizationId, limit = DEFAULT_BATCH_SIZE, client = db }) => {
  const source = await client.query(`
    SELECT oe.*
    FROM operational_events oe
    WHERE oe.organization_id = $1
      AND oe.type IN ('INCIDENT_CREATED', 'INCIDENT_RESOLVED', 'CHECKPOINT_REACHED', 'VEHICLE_OFFLINE', 'TICKET_TRANSFERRED')
      AND (oe.type <> 'TICKET_TRANSFERRED' OR oe.outbound_webhook_eligible_at IS NOT NULL)
      AND NOT EXISTS (
        SELECT 1 FROM outbound_webhook_events owe
        WHERE owe.organization_id = oe.organization_id
          AND owe.occurrence_key = ('operational:' || oe.id::text)
      )
    ORDER BY oe.occurred_at ASC
    LIMIT $2
  `, [organizationId, limit]);
  let created = 0;
  for (const event of source.rows) {
    const payload = serializeOperationalEvent(event);
    const inserted = await client.query(`
      INSERT INTO outbound_webhook_events (organization_id, event_type, payload_version, payload, occurrence_key, occurred_at)
      VALUES ($1, $2, $3, $4::jsonb, $5, $6)
      ON CONFLICT (organization_id, occurrence_key) DO NOTHING
      RETURNING id
    `, [organizationId, payload.type, payload.version, JSON.stringify(payload), `operational:${event.id}`, event.occurred_at]);
    if (inserted.rows[0]) {
      await createDeliveriesForEvent({ organizationId, webhookEventId: inserted.rows[0].id, client });
      created += 1;
    }
  }
  return created;
};

const claimDeliveries = async ({ organizationId, limit = DEFAULT_BATCH_SIZE, workerId, client = db }) => {
  const result = await client.query(`
    WITH claimable AS (
      SELECT id FROM webhook_deliveries
      WHERE organization_id = $1
        AND (attempt_count < $2 OR manual_retry_requested = TRUE)
        AND status IN ($3, $4)
        AND next_attempt_at <= NOW()
        AND (lease_expires_at IS NULL OR lease_expires_at < NOW())
        AND EXISTS (SELECT 1 FROM webhook_endpoints e WHERE e.id = webhook_deliveries.webhook_endpoint_id AND e.enabled = TRUE)
      ORDER BY next_attempt_at ASC, created_at ASC
      LIMIT $5
      FOR UPDATE SKIP LOCKED
    )
    UPDATE webhook_deliveries d
    SET status = $6, attempt_count = d.attempt_count + 1, manual_retry_requested = FALSE,
        claimed_at = NOW(), lease_expires_at = NOW() + ($7 * INTERVAL '1 millisecond'),
        claimed_by = $8, last_attempt_at = NOW(), updated_at = NOW()
    FROM claimable c WHERE d.id = c.id
    RETURNING d.*
  `, [organizationId, MAX_ATTEMPTS, DELIVERY_STATUS.PENDING, DELIVERY_STATUS.RETRYING, limit, DELIVERY_STATUS.RETRYING, LEASE_MS, workerId]);
  return result.rows;
};

const startAttempt = async ({ organizationId, deliveryId, attemptNumber, client = db }) => {
  const result = await client.query(`
    INSERT INTO webhook_delivery_attempts (organization_id, delivery_id, attempt_number)
    VALUES ($1, $2, $3) ON CONFLICT (delivery_id, attempt_number) DO NOTHING RETURNING *
  `, [organizationId, deliveryId, attemptNumber]);
  return result.rows[0] || null;
};

const finishAttempt = async ({ organizationId, deliveryId, attemptNumber, result: outcome, client = db }) => {
  await client.query(`
    UPDATE webhook_delivery_attempts SET completed_at = NOW(), http_status = $4,
      latency_ms = $5, outcome = $6, error_code = $7, error_safe = $8, response_excerpt = $9
    WHERE organization_id = $1 AND delivery_id = $2 AND attempt_number = $3
  `, [organizationId, deliveryId, attemptNumber, outcome.httpStatus, outcome.latencyMs, outcome.outcome, outcome.errorCode, outcome.errorSafe, outcome.responseExcerpt]);
};

const finishDelivery = async ({ delivery, workerId, outcome, client = db }) => {
  const canUpdate = (await client.query(`SELECT id FROM webhook_deliveries WHERE id = $1 AND organization_id = $2 AND claimed_by = $3 AND lease_expires_at > NOW()`, [delivery.id, delivery.organization_id, workerId])).rows[0];
  if (!canUpdate) return false;
  const terminal = outcome.delivered || !outcome.retryable || delivery.attempt_count >= MAX_ATTEMPTS;
  const status = outcome.delivered ? DELIVERY_STATUS.DELIVERED : terminal ? DELIVERY_STATUS.DEAD : DELIVERY_STATUS.RETRYING;
  const retryDelay = outcome.retryAfterMs ?? RETRY_DELAYS_MS[Math.min(delivery.attempt_count, RETRY_DELAYS_MS.length - 1)];
  await client.query(`
    UPDATE webhook_deliveries SET status = $4, next_attempt_at = CASE WHEN $4 = $5 THEN NOW() + ($6 * INTERVAL '1 millisecond') ELSE next_attempt_at END,
      delivered_at = CASE WHEN $4 = $7 THEN NOW() ELSE delivered_at END,
      dead_at = CASE WHEN $4 = $8 THEN NOW() ELSE dead_at END,
      last_http_status = $9, last_latency_ms = $10, last_error_code = $11, last_error_safe = $12,
      claimed_at = NULL, lease_expires_at = NULL, claimed_by = NULL, updated_at = NOW()
    WHERE id = $1 AND organization_id = $2 AND claimed_by = $3
  `, [delivery.id, delivery.organization_id, workerId, status, DELIVERY_STATUS.RETRYING, retryDelay, DELIVERY_STATUS.DELIVERED, DELIVERY_STATUS.DEAD, outcome.httpStatus, outcome.latencyMs, outcome.errorCode, outcome.errorSafe]);
  return true;
};

const sendDelivery = async ({ delivery, workerId, httpClient = axios }) => {
  const started = Date.now();
  let response;
  let outcome;
  const body = typeof delivery.payload === 'string' ? delivery.payload : JSON.stringify(delivery.payload);
  const timestamp = Math.floor(Date.now() / 1000);

  const executionBlock = await db.withTenantTransaction(delivery.organization_id, (client) => getExecutionBlock({
    organizationId: delivery.organization_id,
    endpointId: delivery.webhook_endpoint_id,
    client,
  }));
  if (executionBlock) {
    outcome = {
      delivered: false,
      retryable: false,
      errorCode: executionBlock.code,
      errorSafe: executionBlock.message,
      httpStatus: null,
      responseExcerpt: null,
      latencyMs: Date.now() - started,
      retryAfterMs: null,
      outcome: 'BLOCKED',
    };
    await db.withTenantTransaction(delivery.organization_id, async (client) => {
      await finishAttempt({ organizationId: delivery.organization_id, deliveryId: delivery.id, attemptNumber: delivery.attempt_count, result: outcome, client });
      await finishDelivery({ delivery, workerId, outcome, client });
    });
    logger.info({ organizationId: delivery.organization_id, webhookEndpointId: delivery.webhook_endpoint_id, webhookEventId: delivery.webhook_event_id, deliveryId: delivery.id, attemptNumber: delivery.attempt_count, status: 'BLOCKED', reason: executionBlock.code }, 'Outbound webhook delivery blocked before external request');
    return outcome;
  }

  try {
    assertAllowedWebhookUrl(delivery.target_url);
    const secret = require('./cryptoService').decrypt(delivery.secret_encrypted_snapshot);
    response = await httpClient.post(delivery.target_url, body, {
      timeout: REQUEST_TIMEOUT_MS, maxRedirects: 0, validateStatus: () => true,
      lookup: safeDnsLookup,
      headers: { 'content-type': 'application/json', 'user-agent': 'IdentifiKTe-Webhooks/1', [SIGNATURE_HEADER]: buildSignature({ secret, timestamp, deliveryId: delivery.id, body }), [DELIVERY_HEADER]: delivery.id, [TIMESTAMP_HEADER]: String(timestamp) },
    });
    const success = response.status >= 200 && response.status < 300;
    const failure = classifyFailure({ response });
    outcome = { delivered: success, retryable: !success && failure.retryable, errorCode: success ? null : failure.code, errorSafe: success ? null : `El endpoint respondió HTTP ${response.status}.`, httpStatus: response.status, responseExcerpt: success ? safeResponseExcerpt(response) : safeResponseExcerpt(response), latencyMs: Date.now() - started, retryAfterMs: retryAfterMs(response), outcome: success ? 'DELIVERED' : 'FAILED' };
  } catch (error) {
    const failure = classifyFailure(error);
    outcome = { delivered: false, retryable: failure.retryable, errorCode: failure.code, errorSafe: failure.code === 'TIMEOUT' ? 'El endpoint no respondió dentro del tiempo límite.' : 'No se pudo conectar con el endpoint.', httpStatus: error?.response?.status || null, responseExcerpt: safeResponseExcerpt(error?.response), latencyMs: Date.now() - started, retryAfterMs: null, outcome: 'FAILED' };
  }
  await db.withTenantTransaction(delivery.organization_id, async (client) => {
    await finishAttempt({ organizationId: delivery.organization_id, deliveryId: delivery.id, attemptNumber: delivery.attempt_count, result: outcome, client });
    await finishDelivery({ delivery, workerId, outcome, client });
  });
  logger.info({ organizationId: delivery.organization_id, webhookEndpointId: delivery.webhook_endpoint_id, webhookEventId: delivery.webhook_event_id, deliveryId: delivery.id, attemptNumber: delivery.attempt_count, status: outcome.delivered ? 'DELIVERED' : 'FAILED', httpStatus: outcome.httpStatus, latencyMs: outcome.latencyMs }, 'Outbound webhook delivery processed');
  return outcome;
};

const runDeliveryWorker = async ({ organizationId, limit = DEFAULT_BATCH_SIZE, workerId = `webhook-worker-${process.pid}`, httpClient = axios } = {}) => {
  if (!organizationId) throw new Error('organizationId is required');
  await db.withTenantTransaction(organizationId, (client) => reconcileOperationalEvents({ organizationId, limit, client }));
  const deliveries = await db.withTenantTransaction(organizationId, (client) => claimDeliveries({ organizationId, limit, workerId, client }));
  for (const delivery of deliveries) {
    await db.withTenantTransaction(organizationId, (client) => startAttempt({ organizationId, deliveryId: delivery.id, attemptNumber: delivery.attempt_count, client }));
    await sendDelivery({ delivery, workerId, httpClient });
  }
  return deliveries.length;
};

const toDeliveryDto = (row) => ({ id: row.id, eventType: row.event_type, status: row.status, attemptCount: row.attempt_count, lastHttpStatus: row.last_http_status, lastAttemptAt: row.last_attempt_at, deliveredAt: row.delivered_at, createdAt: row.created_at });

const listDeliveries = async ({ organizationId, endpointId, status, limit = 50, client = db }) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const params = [organizationId, endpointId];
  const statusClause = status ? 'AND d.status = $3' : '';
  if (status) params.push(status);
  const result = await client.query(`SELECT d.* FROM webhook_deliveries d WHERE d.organization_id = $1 AND d.webhook_endpoint_id = $2 ${statusClause} ORDER BY d.created_at DESC LIMIT ${safeLimit}`, params);
  return result.rows.map(toDeliveryDto);
};

const getDeliveryDetail = async ({ organizationId, endpointId, deliveryId, client = db }) => {
  const deliveryResult = await client.query('SELECT * FROM webhook_deliveries WHERE organization_id = $1 AND webhook_endpoint_id = $2 AND id = $3', [organizationId, endpointId, deliveryId]);
  const delivery = deliveryResult.rows[0];
  if (!delivery) return null;
  const attempts = await client.query('SELECT id, attempt_number, started_at, completed_at, http_status, latency_ms, outcome, error_code, error_safe, response_excerpt FROM webhook_delivery_attempts WHERE organization_id = $1 AND delivery_id = $2 ORDER BY attempt_number ASC', [organizationId, deliveryId]);
  return { ...toDeliveryDto(delivery), payload: delivery.payload, attempts: attempts.rows };
};

const requestManualRetry = async ({ organizationId, endpointId, deliveryId, client = db }) => {
  await assertExecutionAllowed({ organizationId, endpointId, client });
  const result = await client.query(`UPDATE webhook_deliveries SET status = $4, manual_retry_requested = TRUE, next_attempt_at = NOW(), dead_at = NULL, updated_at = NOW() WHERE organization_id = $1 AND webhook_endpoint_id = $2 AND id = $3 AND status IN ($5, $6) RETURNING id`, [organizationId, endpointId, deliveryId, DELIVERY_STATUS.PENDING, DELIVERY_STATUS.DEAD, DELIVERY_STATUS.FAILED]);
  if (!result.rows[0]) return null;
  return result.rows[0];
};

const createTestDelivery = async ({ organizationId, endpoint, createdBy, client = db }) => {
  await assertExecutionAllowed({ organizationId, endpointId: endpoint.id, client });
  if (!endpoint.enabled) {
    const error = new Error('El webhook está desactivado.'); error.statusCode = 409; error.code = 'WEBHOOK_DISABLED'; throw error;
  }
  const testId = `evt_test_${crypto.randomUUID()}`;
  const occurredAt = new Date().toISOString();
  const payload = { id: testId, type: 'webhook.test', version: '1', created_at: occurredAt, organization_id: organizationId, data: { message: 'IdentifiKTe webhook test' } };
  const event = await client.query(`INSERT INTO outbound_webhook_events (organization_id, event_type, payload_version, payload, occurrence_key, occurred_at) VALUES ($1, 'webhook.test', '1', $2::jsonb, $3, $4) RETURNING id`, [organizationId, JSON.stringify(payload), `test:${crypto.randomUUID()}`, occurredAt]);
  const delivery = await client.query(`INSERT INTO webhook_deliveries (organization_id, webhook_event_id, webhook_endpoint_id, event_type, payload_version, payload, target_url, secret_encrypted_snapshot) VALUES ($1, $2, $3, 'webhook.test', '1', $4::jsonb, $5, $6) RETURNING id, event_type, status, attempt_count, created_at`, [organizationId, event.rows[0].id, endpoint.id, JSON.stringify(payload), endpoint.url, endpoint.secret_encrypted]);
  return { ...toDeliveryDto(delivery.rows[0]), test: true };
};

module.exports = { DELIVERY_STATUS, RETRY_DELAYS_MS, MAX_ATTEMPTS, LEASE_MS, REQUEST_TIMEOUT_MS, MAX_CLOCK_SKEW_SECONDS, classifyFailure, safeResponseExcerpt, normalizeIpLiteral, isPrivateAddress, assertAllowedWebhookUrl, safeDnsLookup, buildSignature, getExecutionBlock, assertExecutionAllowed, createDeliveriesForEvent, reconcileOperationalEvents, claimDeliveries, startAttempt, finishAttempt, finishDelivery, sendDelivery, runDeliveryWorker, toDeliveryDto, listDeliveries, getDeliveryDetail, requestManualRetry, createTestDelivery };
