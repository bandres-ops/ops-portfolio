const crypto = require('node:crypto');
const db = require('../config/database');
const { logger } = require('../config/logger');
const mercadoPagoService = require('./mercadoPagoService');
const { getOrganizationAccessToken } = require('./mercadoPagoCredentialService');
const { reconcileProviderSnapshot, recordProviderPaymentEvent } = require('./financialLedgerService');
const { ensureRegistrationQrCode } = require('./registrationQrCode');
const { queueRegistrationQrEmail } = require('./registrationEmail');
const { ensureGuestAccount } = require('./registrationCore');
const { createPersistedMagicLink, deletePersistedMagicLink } = require('./magicLinkService');

const BATCH_SIZE = 12;
const MAX_ATTEMPTS = 6;
const LEASE_SECONDS = 180;
const BACKOFF_BASE_SECONDS = 60;
const BACKOFF_MAX_SECONDS = 6 * 60 * 60;
const retryDelaySeconds = (attempt) => Math.min(BACKOFF_BASE_SECONDS * (2 ** Math.max(0, Number(attempt || 1) - 1)), BACKOFF_MAX_SECONDS);

const eventFrom = (row) => ({ id: row.event_id, name: row.event_name, slug: row.event_slug, start_date: row.event_start_date, end_date: row.event_end_date, location: row.event_location, settings: row.event_settings, organization_id: row.organization_id });
const safeFee = (payment) => {
  const fees = Array.isArray(payment?.fee_details) ? payment.fee_details.filter((item) => item?.type === 'mercadopago_fee').map((item) => Number(item.amount)).filter(Number.isFinite) : [];
  return fees.length ? Math.round(fees.reduce((sum, amount) => sum + amount, 0) * 100) / 100 : null;
};
const safeProviderSnapshot = (payment) => {
  const details = payment?.transaction_details || {};
  return {
    id: String(payment?.id || ''), external_reference: payment?.external_reference ? String(payment.external_reference).slice(0, 255) : null,
    status: String(payment?.status || '').slice(0, 40), status_detail: String(payment?.status_detail || '').slice(0, 100),
    transaction_amount: Number.isFinite(Number(payment?.transaction_amount)) ? Number(payment.transaction_amount) : null,
    currency_id: payment?.currency_id ? String(payment.currency_id).toUpperCase().slice(0, 10) : null,
    processor_fee: safeFee(payment), net_received_amount: Number.isFinite(Number(details.net_received_amount)) ? Number(details.net_received_amount) : null,
    money_release_date: payment?.money_release_date && !Number.isNaN(Date.parse(payment.money_release_date)) ? new Date(payment.money_release_date).toISOString() : null,
    date_approved: payment?.date_approved && !Number.isNaN(Date.parse(payment.date_approved)) ? new Date(payment.date_approved).toISOString() : null,
    collector_id: payment?.collector_id == null ? null : String(payment.collector_id),
  };
};

const compareProviderPayment = ({ registration, payment }) => {
  const reconciliation = reconcileProviderSnapshot({ registration, payment });
  const reference = mercadoPagoService.getPaymentReferenceId(payment);
  const discrepancies = [...reconciliation.mismatches];
  if (reference !== String(registration.id)) discrepancies.push('external_reference');
  if (registration.provider_payment_id && String(payment.id) !== String(registration.provider_payment_id)) discrepancies.push('provider_payment_id');
  if (registration.mp_user_id && payment.collector_id != null && String(registration.mp_user_id) !== String(payment.collector_id)) discrepancies.push('collector_id');
  if (payment.metadata?.registration_id && String(payment.metadata.registration_id) !== String(registration.id)) discrepancies.push('metadata_registration_id');
  if (payment.metadata?.event_id && String(payment.metadata.event_id) !== String(registration.event_id)) discrepancies.push('event_id');
  const mappedStatus = mercadoPagoService.mapMercadoPagoStatus(payment.status);
  if (registration.payment_status === 'paid' && mappedStatus !== 'paid') discrepancies.push('provider_status');
  if (['refunded','charged_back','cancelled'].includes(mappedStatus)) discrepancies.push('provider_terminal_status');
  const uniqueDiscrepancies = [...new Set(discrepancies)];
  return { ...reconciliation, matched: uniqueDiscrepancies.length === 0, mappedStatus, discrepancies: uniqueDiscrepancies };
};

const createOrgNotification = async (client, { organizationId, eventId, entityId, actionId, title, message }) => {
  const recipients = await client.query("SELECT id FROM users WHERE organization_id = $1 AND status = 'active' AND role IN ('owner','admin')", [organizationId]);
  for (const recipient of recipients.rows) {
    await client.query(`INSERT INTO internal_notifications
      (organization_id,event_id,action_id,recipient_user_id,type,entity_type,entity_id,title,message,idempotency_key)
      VALUES ($1,$2,$3,$4,'FINANCIAL_RECONCILIATION','registration',$5,$6,$7,$8)
      ON CONFLICT (organization_id,idempotency_key) DO NOTHING`,
    [organizationId, eventId, actionId, recipient.id, entityId, title, message, `payment-reconciliation:${entityId}:${actionId}:${recipient.id}`]);
  }
};

const createPlatformNotification = async ({ organizationId, eventId, entityId, actionId, title, message }) => db.withGlobalTransaction(
  { actor: { type: 'worker', name: 'payment-reconciliation' }, reason: 'notify-superadmin-payment-reconciliation' },
  async (client) => {
    const recipients = await client.query("SELECT id FROM users WHERE role='superadmin' AND status='active'");
    for (const recipient of recipients.rows) {
      await client.query(`INSERT INTO internal_notifications
        (organization_id,event_id,action_id,recipient_user_id,type,entity_type,entity_id,title,message,idempotency_key)
        VALUES ($1,$2,$3,$4,'PAYMENT_RECONCILIATION','registration',$5,$6,$7,$8)
        ON CONFLICT (organization_id,idempotency_key) DO NOTHING`,
      [organizationId,eventId,actionId,recipient.id,entityId,title,message,`payment-reconciliation:${entityId}:${actionId}:${recipient.id}`]);
    }
  }
);

const claimJobs = () => db.withGlobalTransaction(
  { actor: { type: 'worker', name: 'payment-reconciliation' }, reason: 'claim-mercadopago-payment-reconciliation' },
  async (client) => {
    await client.query(`UPDATE payment_reconciliation_state SET status='retry',lock_token=NULL,lease_until=NULL,next_attempt_at=NOW(),updated_at=NOW()
      WHERE status='processing' AND lease_until < NOW() AND attempts < max_attempts`);
    await client.query(`UPDATE payment_reconciliation_state SET status='exhausted',lock_token=NULL,lease_until=NULL,updated_at=NOW()
      WHERE status='processing' AND lease_until < NOW() AND attempts >= max_attempts`);
    await client.query(`UPDATE payment_reconciliation_state s SET status='exhausted',lock_token=NULL,lease_until=NULL,updated_at=NOW()
      FROM registrations_base r WHERE r.id=s.registration_id AND r.organization_id=s.organization_id
        AND r.payment_status='pending' AND r.created_at < NOW() - INTERVAL '72 hours'
        AND s.status IN ('queued','retry')`);
    await client.query(`
      WITH candidates AS (
        SELECT r.organization_id,r.id FROM registrations_base r
         WHERE r.deleted_at IS NULL AND r.payment_provider = 'mercadopago'
           AND ((r.payment_status = 'pending' AND r.created_at < NOW() - INTERVAL '3 minutes')
             OR (r.payment_status = 'paid' AND r.qr_code IS NULL AND r.provider_payment_id IS NOT NULL))
           AND NOT EXISTS (SELECT 1 FROM payment_reconciliation_state old WHERE old.registration_id=r.id AND old.organization_id=r.organization_id)
         ORDER BY r.created_at ASC LIMIT 100
      )
      INSERT INTO payment_reconciliation_state (organization_id,registration_id,status,next_attempt_at)
      SELECT organization_id,id,'queued',NOW() FROM candidates
      ON CONFLICT (registration_id) DO NOTHING`);
    const claimed = await client.query(`
      WITH due AS (
        SELECT s.id FROM payment_reconciliation_state s
          JOIN registrations_base r ON r.id=s.registration_id AND r.organization_id=s.organization_id
         WHERE s.status IN ('queued','retry') AND s.next_attempt_at <= NOW()
           AND s.attempts < s.max_attempts AND (s.lease_until IS NULL OR s.lease_until < NOW())
           AND ((r.payment_status='pending' AND r.payment_provider='mercadopago')
             OR (r.payment_status='paid' AND r.qr_code IS NULL AND r.provider_payment_id IS NOT NULL)
             OR (r.payment_status='pending' AND EXISTS (SELECT 1 FROM ticket_checkout_preference_attempts a WHERE a.registration_id=r.id AND a.organization_id=r.organization_id AND a.status='unknown')))
         ORDER BY s.next_attempt_at ASC,s.updated_at ASC
         LIMIT $1 FOR UPDATE OF s SKIP LOCKED
      )
      UPDATE payment_reconciliation_state s
         SET status='processing',attempts=s.attempts+1,lock_token=gen_random_uuid(),
             lease_until=NOW() + ($2::int * INTERVAL '1 second'),updated_at=NOW()
        FROM due WHERE s.id=due.id
      RETURNING s.id AS state_id,s.organization_id,s.registration_id,s.attempts,s.max_attempts,s.lock_token`, [BATCH_SIZE, LEASE_SECONDS]);
    return claimed.rows;
  }
);

const loadClaim = async (claim) => db.withTenantTransaction(claim.organization_id, async (client) => {
  const result = await client.query(`SELECT r.*,e.name AS event_name,e.slug AS event_slug,e.start_date AS event_start_date,
      e.end_date AS event_end_date,e.location AS event_location,e.settings AS event_settings,
      bd.mp_access_token,bd.mp_user_id
    FROM registrations_base r JOIN events_base e ON e.id=r.event_id
    LEFT JOIN billing_details bd ON bd.organization_id=r.organization_id
    JOIN payment_reconciliation_state s ON s.registration_id=r.id AND s.organization_id=r.organization_id
   WHERE r.id=$1 AND s.id=$2 AND s.lock_token=$3 AND s.status='processing'
   FOR UPDATE OF r,s`, [claim.registration_id, claim.state_id, claim.lock_token]);
  return result.rows[0] || null;
});

const persistSnapshot = async (client, registration, payment, discrepancies) => {
  const snapshot = safeProviderSnapshot(payment);
  const snapshotHash = crypto.createHash('sha256').update(JSON.stringify({ ...snapshot, discrepancies })).digest('hex');
  await client.query(`INSERT INTO payment_provider_snapshots
    (organization_id,registration_id,provider_payment_id,external_reference,provider_status,status_detail,amount,currency,processor_fee,net_received_amount,money_release_date,checked_at,discrepancies,snapshot_hash)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),$12::jsonb,$13)
    ON CONFLICT (organization_id,provider_payment_id,snapshot_hash) DO NOTHING`,
  [registration.organization_id, registration.id, snapshot.id, snapshot.external_reference, snapshot.status, snapshot.status_detail, snapshot.transaction_amount, snapshot.currency_id, snapshot.processor_fee, snapshot.net_received_amount, snapshot.money_release_date, JSON.stringify(discrepancies), snapshotHash]);
  return snapshot;
};

const finalizeState = (client, claim, status, errorCode = null, delaySeconds = 0) => client.query(`
  UPDATE payment_reconciliation_state SET status=$1,last_error_code=$2,last_checked_at=NOW(),
    next_attempt_at=NOW()+($3::int * INTERVAL '1 second'),lease_until=NULL,lock_token=NULL,updated_at=NOW()
  WHERE id=$4 AND lock_token=$5`, [status, errorCode, delaySeconds, claim.state_id, claim.lock_token]);

const markFailure = async (claim, error) => {
  const safeCode = String(error?.code || 'PROVIDER_LOOKUP_FAILED').replace(/[^A-Z0-9_]/gi, '').slice(0, 80);
  const delay = retryDelaySeconds(claim.attempts);
  const status = claim.attempts >= Math.min(claim.max_attempts, MAX_ATTEMPTS) ? 'exhausted' : 'retry';
  await db.withTenantTransaction(claim.organization_id, async (client) => {
    const updated = await finalizeState(client, claim, status, safeCode, delay);
    if (updated.rowCount === 1 && ((claim.attempts === 1 && safeCode === 'MERCADOPAGO_DISCONNECTED') || status === 'exhausted')) {
      const event = await client.query('SELECT event_id FROM registrations_base WHERE id=$1 AND organization_id=$2', [claim.registration_id, claim.organization_id]);
      if (event.rows[0]) {
        claim.event_id = event.rows[0].event_id;
        await createOrgNotification(client, {
        organizationId: claim.organization_id, eventId: event.rows[0].event_id, entityId: claim.registration_id,
        actionId: safeCode === 'MERCADOPAGO_DISCONNECTED' ? 'oauth-disconnected' : 'retry-exhausted',
        title: safeCode === 'MERCADOPAGO_DISCONNECTED' ? 'Mercado Pago desconectado' : 'Cobro pendiente de revisión',
        message: safeCode === 'MERCADOPAGO_DISCONNECTED' ? 'No fue posible consultar el pago porque la cuenta de Mercado Pago está desconectada. Reconectala para reanudar la verificación.' : 'Se agotaron los reintentos automáticos de verificación; el pago requiere revisión.',
        });
      }
    }
  });
  if (claim.event_id && (safeCode === 'MERCADOPAGO_DISCONNECTED' || status === 'exhausted')) await createPlatformNotification({ organizationId: claim.organization_id, eventId: claim.event_id, entityId: claim.registration_id, actionId: status === 'exhausted' ? 'retry-exhausted' : 'oauth-disconnected', title: 'Incidencia de conciliación', message: 'Una operación requiere revisión por falta de acceso o reintentos agotados.' });
  logger.warn({ organizationId: claim.organization_id, registrationId: claim.registration_id, stateId: claim.state_id, attempt: claim.attempts, errorCode: safeCode }, 'Payment reconciliation attempt failed');
};

const processClaim = async (claim) => {
  const registration = await loadClaim(claim);
  if (!registration) return { status: 'lease_lost' };
  let token;
  try {
    token = await db.withTenantTransaction(claim.organization_id, () => getOrganizationAccessToken(claim.organization_id));
  } catch (error) {
    if (error?.code !== 'MERCADOPAGO_DISCONNECTED') {
      await markFailure(claim, error);
      return { status: 'retry' };
    }
    await markFailure(claim, Object.assign(new Error('Mercado Pago account is disconnected'), { code: 'MERCADOPAGO_DISCONNECTED' }));
    return { status: 'retry' };
  }

  try {
    const reference = String(registration.id);
    let payment = null;
    if (registration.provider_payment_id) {
      payment = await mercadoPagoService.fetchPayment(registration.provider_payment_id, token);
    } else {
      const matches = await mercadoPagoService.searchPaymentsByExternalReference(reference, token);
      const exactMatches = matches.filter((item) => String(item.external_reference || '') === reference);
      if (exactMatches.length > 1) {
        await persistDiscrepancy(claim, registration, null, ['multiple_provider_payments']);
        return { status: 'discrepancy' };
      }
      payment = exactMatches[0] || null;
    }
    if (!payment) {
      await markFailure(claim, Object.assign(new Error('No matching provider payment yet'), { code: 'PAYMENT_NOT_FOUND_YET' }));
      return { status: 'retry' };
    }
    const validation = compareProviderPayment({ registration, payment });
    const snapshotCheck = validation;
    const discrepancies = validation.discrepancies;
    if (discrepancies.length) {
      await persistDiscrepancy(claim, registration, payment, [...new Set(discrepancies)]);
      return { status: 'discrepancy' };
    }
    return await applyVerifiedPayment(claim, registration, payment, snapshotCheck);
  } catch (error) {
    await markFailure(claim, error);
    return { status: 'retry' };
  }
};

const persistDiscrepancy = async (claim, registration, payment, discrepancies) => {
  const result = await db.withTenantTransaction(claim.organization_id, async (client) => {
    if (payment) await persistSnapshot(client, registration, payment, discrepancies);
    await finalizeState(client, claim, 'discrepancy', discrepancies[0] || 'PROVIDER_MISMATCH');
    await createOrgNotification(client, { organizationId: registration.organization_id, eventId: registration.event_id, entityId: registration.id, actionId: `discrepancy:${discrepancies.join(',')}`, title: 'Revisar un cobro', message: `La verificación automática encontró diferencias (${discrepancies.join(', ')}).` });
    logger.warn({ organizationId: registration.organization_id, eventId: registration.event_id, registrationId: registration.id, discrepancyCodes: discrepancies }, 'Payment reconciliation discrepancy');
    return { status: 'discrepancy' };
  });
  await createPlatformNotification({ organizationId: registration.organization_id, eventId: registration.event_id, entityId: registration.id, actionId: `discrepancy:${discrepancies.join(',')}`, title: 'Diferencia en un cobro', message: `La conciliación detectó una discrepancia (${discrepancies.join(', ')}).` });
  return result;
};

const applyVerifiedPayment = async (claim, registration, payment, reconciliation) => db.withTenantTransaction(claim.organization_id, async (client) => {
  const locked = await client.query(`SELECT r.* FROM registrations_base r JOIN payment_reconciliation_state s
      ON s.registration_id=r.id AND s.organization_id=r.organization_id
    WHERE r.id=$1 AND s.id=$2 AND s.lock_token=$3 AND s.status='processing' FOR UPDATE OF r,s`, [registration.id, claim.state_id, claim.lock_token]);
  const current = locked.rows[0];
  if (!current) return { status: 'lease_lost' };
  const discrepancies = [];
  const snapshot = await persistSnapshot(client, registration, payment, discrepancies);
  const mapped = reconciliation.mappedStatus;
  let resolvedStatus = current.payment_status;
  if (current.payment_status === 'pending' && mapped === 'paid') resolvedStatus = 'paid';
  else if (current.payment_status === 'pending' && mapped === 'failed') resolvedStatus = 'failed';

  if (resolvedStatus !== current.payment_status || !current.provider_payment_id) {
    const paidAt = resolvedStatus === 'paid' ? payment.date_approved || current.paid_at || new Date().toISOString() : current.paid_at;
    const update = await client.query(`UPDATE registrations_base SET
      provider_payment_id=$1,payment_id=$1,payment_status=$2,paid_at=CASE WHEN $2='paid' THEN $3::timestamp without time zone ELSE paid_at END,
      payment_approved_at=CASE WHEN $2='paid' THEN $3::timestamptz ELSE payment_approved_at END,processor_fee=COALESCE($4,processor_fee),
      money_release_date=$5,additional_data=jsonb_set(COALESCE(additional_data,'{}'::jsonb),'{mp_status}',to_jsonb($6::text),true),updated_at=NOW()
      WHERE id=$7 AND organization_id=$8 AND payment_status IN ('pending','paid') RETURNING *`,
    [snapshot.id, resolvedStatus, paidAt, snapshot.processor_fee, snapshot.money_release_date, snapshot.status, current.id, claim.organization_id]);
    if (update.rowCount !== 1) return { status: 'state_changed' };
    if (resolvedStatus === 'paid') {
      const updated = update.rows[0];
      const qrResult = await ensureRegistrationQrCode(client, updated);
      const attendee = await ensureGuestAccount(client, updated.email, updated.full_name);
      const { token: magicToken, tokenHash } = await createPersistedMagicLink({ client, attendeeId: attendee.id });
      const emailJob = await queueRegistrationQrEmail({ registration: { ...registration, ...updated, qr_code: qrResult.qrCode, qr_image_url: qrResult.qrImageUrl }, event: eventFrom(registration), qrKey: qrResult.qrKey, magicToken }, { client, correlationId: `reconcile-${claim.state_id}` });
      if (!emailJob) await deletePersistedMagicLink({ client, tokenHash });
      await recordProviderPaymentEvent({ registration: updated, event: eventFrom(registration), payment, providerEventId: `reconcile:${claim.state_id}`, providerPaymentId: snapshot.id, resolvedStatus, processorFee: snapshot.processor_fee, client });
      if (current.payment_status !== 'paid') await createOrgNotification(client, { organizationId: claim.organization_id, eventId: current.event_id, entityId: current.id, actionId: `recovered:${snapshot.id}`, title: 'Pago recuperado', message: 'Mercado Pago confirmó el pago; la entrada quedó disponible y su comunicación fue encolada.' });
      await finalizeState(client, claim, 'verified');
      return { status: current.payment_status === 'paid' ? 'ticket_recovered' : 'payment_recovered', registrationId: current.id };
    }
    await recordProviderPaymentEvent({ registration: update.rows[0], event: eventFrom(registration), payment, providerEventId: `reconcile:${claim.state_id}`, providerPaymentId: snapshot.id, resolvedStatus, processorFee: snapshot.processor_fee, client });
  } else if (resolvedStatus === 'paid' && !current.qr_code) {
    const qrResult = await ensureRegistrationQrCode(client, current);
    const attendee = await ensureGuestAccount(client, current.email, current.full_name);
    const { token: magicToken, tokenHash } = await createPersistedMagicLink({ client, attendeeId: attendee.id });
    const emailJob = await queueRegistrationQrEmail({ registration: { ...registration, ...current, qr_code: qrResult.qrCode, qr_image_url: qrResult.qrImageUrl }, event: eventFrom(registration), qrKey: qrResult.qrKey, magicToken }, { client, correlationId: `reconcile-${claim.state_id}` });
    if (!emailJob) await deletePersistedMagicLink({ client, tokenHash });
    await recordProviderPaymentEvent({ registration: current, event: eventFrom(registration), payment, providerEventId: `reconcile:${claim.state_id}`, providerPaymentId: snapshot.id, resolvedStatus, processorFee: snapshot.processor_fee, client });
    await createOrgNotification(client, { organizationId: claim.organization_id, eventId: current.event_id, entityId: current.id, actionId: `ticket-recovered:${snapshot.id}`, title: 'Entrada recuperada', message: 'Se emitió el QR faltante y se encoló su comunicación.' });
    await finalizeState(client, claim, 'verified');
    return { status: 'ticket_recovered', registrationId: current.id };
  }
  await finalizeState(client, claim, 'verified');
  if (resolvedStatus === 'pending') {
    await client.query(`UPDATE payment_reconciliation_state SET status='queued',attempts=0,next_attempt_at=NOW()+INTERVAL '15 minutes',lease_until=NULL,lock_token=NULL,updated_at=NOW()
      WHERE id=$1 AND lock_token IS NULL`, [claim.state_id]);
  }
  return { status: 'verified', registrationId: current.id, paymentStatus: resolvedStatus };
});

const runReconciliationBatch = async () => {
  const claims = await claimJobs();
  const results = [];
  for (const claim of claims) {
    try { results.push(await processClaim(claim)); }
    catch (error) { await markFailure(claim, error); results.push({ status: 'retry' }); }
  }
  return results;
};

module.exports = { BATCH_SIZE, MAX_ATTEMPTS, retryDelaySeconds, safeProviderSnapshot, compareProviderPayment, runReconciliationBatch, processClaim };
