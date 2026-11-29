const db = require('../config/database');
const crypto = require('node:crypto');
const { AppError } = require('../middleware/errorHandler');
const mercadoPagoService = require('../services/mercadoPagoService');
const { getOrganizationAccessToken } = require('../services/mercadoPagoCredentialService');
const { buildOrganizationOnlinePaymentScope } = require('./organizationOnlinePaymentScope');

const CATEGORIES = new Set(['payment_missing', 'ticket_missing', 'funds_unavailable', 'amount_mismatch', 'refund', 'duplicate_charge', 'other']);
const STATUSES = new Set(['open', 'in_review', 'waiting_reply', 'referred_provider', 'resolved', 'closed']);
const cleanText = (value, max) => String(value || '').trim().slice(0, max);
const containsSensitivePaymentData = (value) => /\b(access[_ -]?token|client[_ -]?secret|password|security code|cvv|cvc)\b|\b(?:\d[ -]*?){13,19}\b/i.test(String(value || ''));
const organizationIdFor = (req) => {
  const id = req.user?.organizationId;
  if (!id) throw new AppError('No se pudo determinar la organización.', 403, 'ORGANIZATION_REQUIRED');
  return id;
};

const notifyCaseAudience = async (client, { organizationId, eventId, caseId, messageId, audience, resolved = false }) => {
  if (!eventId || !messageId) return;
  const audienceResult = audience === 'platform'
    ? await client.query("SELECT id FROM users WHERE role='superadmin' AND status='active'")
    : await client.query("SELECT id FROM users WHERE organization_id=$1 AND role IN ('owner','admin') AND status='active'", [organizationId]);
  for (const recipient of audienceResult.rows) {
    await client.query(`INSERT INTO internal_notifications
      (organization_id,event_id,action_id,recipient_user_id,type,entity_type,entity_id,title,message,idempotency_key)
      VALUES ($1,$2,$3,$4,'FINANCIAL_CASE','financial_support_case',$5,$6,$7,$8)
      ON CONFLICT (organization_id,idempotency_key) DO NOTHING`, [organizationId,eventId,`case-message:${messageId}`,recipient.id,caseId,resolved ? 'Caso financiero resuelto' : 'Actualización de caso financiero',resolved ? 'Soporte actualizó el caso financiero.' : 'Hay una nueva actualización en un caso financiero.',`financial-case:${caseId}:message:${messageId}:recipient:${recipient.id}`]);
  }
};

const getOrganizationFinancialSummary = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const { values, conditions } = buildOrganizationOnlinePaymentScope(organizationId, req.query);
    const result = await db.query(
      `SELECT currency,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved'))::int AS approved_count,
        COALESCE(SUM(COALESCE(r.buyer_total,r.ticket_price)) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved')), 0) AS gross_confirmed,
        COALESCE(SUM(CASE
          WHEN fee_report.reported_movement_count > 0 THEN COALESCE(fee_report.confirmed_fee,0)
          WHEN LOWER(r.payment_status) IN ('paid','approved') AND snap.provider_status = 'approved' AND snap.discrepancies = '[]'::jsonb
            AND (snap.marketplace_fee_status = 'confirmed'
              OR (snap.marketplace_fee_status IN ('partially_reversed','reversed') AND snap.marketplace_fee_reversed IS NOT NULL))
            AND snap.marketplace_fee_confirmed IS NOT NULL
          THEN snap.marketplace_fee_confirmed - COALESCE(snap.marketplace_fee_reversed, 0)
          ELSE 0 END), 0) AS platform_fee_confirmed,
        COUNT(*) FILTER (WHERE fee_report.reported_movement_count > 0)::int AS platform_fee_reported_registration_count,
        COUNT(*) FILTER (WHERE fee_report.unresolved_count > 0 OR (LOWER(r.payment_status) IN ('paid','approved') AND (
          fee_report.reported_movement_count = 0 AND (snap.provider_status IS DISTINCT FROM 'approved' OR snap.discrepancies IS DISTINCT FROM '[]'::jsonb
          OR snap.marketplace_fee_confirmed IS NULL
          OR (snap.marketplace_fee_status IS DISTINCT FROM 'confirmed'
            AND NOT (snap.marketplace_fee_status IN ('partially_reversed','reversed') AND snap.marketplace_fee_reversed IS NOT NULL))
        ))))::int AS platform_fee_unknown_count,
        COALESCE(SUM(r.identifikte_fee_amount) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved')), 0) AS platform_fee_requested,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved') AND r.identifikte_fee_amount IS NULL)::int AS platform_fee_requested_unknown_count,
        COALESCE(SUM(snap.processor_fee) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved')
          AND snap.provider_status='approved' AND snap.discrepancies='[]'::jsonb), 0) AS processor_fee_confirmed,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved') AND (
          snap.processor_fee IS NULL OR snap.provider_status IS DISTINCT FROM 'approved' OR snap.discrepancies IS DISTINCT FROM '[]'::jsonb
        ))::int AS processor_fee_unknown_count,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) = 'pending')::int AS pending_count,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('rejected','failed'))::int AS rejected_count,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('refunded','charged_back','chargeback'))::int AS refunded_or_disputed_count,
        COALESCE(SUM(COALESCE(r.buyer_total,r.ticket_price)) FILTER (WHERE LOWER(r.payment_status) = 'refunded'), 0) AS refunded,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('charged_back','chargeback'))::int AS disputes,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved') AND r.money_release_date IS NULL)::int AS availability_unknown_count,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved') AND r.money_release_date IS NOT NULL)::int AS release_date_reported_count,
        COALESCE(SUM(snap.net_received_amount) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved') AND snap.provider_status='approved' AND snap.discrepancies='[]'::jsonb),0) AS net_received_confirmed,
        COUNT(*) FILTER (WHERE LOWER(r.payment_status) IN ('paid','approved') AND snap.provider_status='approved' AND snap.net_received_amount IS NOT NULL AND snap.discrepancies='[]'::jsonb)::int AS net_received_confirmed_count
       FROM registrations_base r
       INNER JOIN events e ON e.id=r.event_id
      LEFT JOIN LATERAL (SELECT COUNT(*) FILTER (WHERE m.match_status='matched')::int AS movement_count,
        COUNT(*) FILTER (WHERE m.match_status<>'superseded')::int AS reported_movement_count,
        COUNT(*) FILTER (WHERE m.match_status IN ('pending','unsupported'))::int AS unresolved_count,
        -SUM(m.marketplace_fee_amount) FILTER (WHERE m.match_status='matched') AS confirmed_fee
        FROM mercadopago_fee_report_movements m WHERE m.organization_id=r.organization_id AND m.registration_id=r.id) fee_report
        ON TRUE
      LEFT JOIN LATERAL (SELECT net_received_amount,provider_status,processor_fee,marketplace_fee_confirmed,marketplace_fee_reversed,marketplace_fee_status,discrepancies FROM payment_provider_snapshots s
         WHERE s.registration_id=r.id AND s.organization_id=r.organization_id ORDER BY checked_at DESC LIMIT 1) snap ON TRUE
       WHERE ${conditions.join(' AND ')}
       GROUP BY r.currency`, values
    );
    const currencies = result.rows.map((row) => ({
      currency: row.currency || 'ARS', approvedCount: Number(row.approved_count || 0),
      pendingCount: Number(row.pending_count || 0), rejectedCount: Number(row.rejected_count || 0),
      refundedOrDisputedCount: Number(row.refunded_or_disputed_count || 0),
      grossConfirmed: Number(row.gross_confirmed || 0),
      platformFeeConfirmed: Number(row.platform_fee_unknown_count || 0) === 0
        && (Number(row.approved_count || 0) > 0 || Number(row.platform_fee_reported_registration_count || 0) > 0)
        ? Number(row.platform_fee_confirmed || 0) : null,
      platformFeeUnknownCount: Number(row.platform_fee_unknown_count || 0),
      platformFeeRequested: Number(row.platform_fee_requested_unknown_count || 0) === 0 && Number(row.approved_count || 0) > 0 ? Number(row.platform_fee_requested || 0) : null,
      platformFeeRequestedCount: Number(row.approved_count || 0) - Number(row.platform_fee_requested_unknown_count || 0),
      platformFeeRequestedUnknownCount: Number(row.platform_fee_requested_unknown_count || 0),
      processorFeeConfirmed: Number(row.processor_fee_unknown_count || 0) === 0 && Number(row.approved_count || 0) > 0 ? Number(row.processor_fee_confirmed || 0) : null,
      netReceivedConfirmed: Number(row.net_received_confirmed_count) ? Number(row.net_received_confirmed) : null,
      netReceivedConfirmedCount: Number(row.net_received_confirmed_count || 0),
      netReceivedConfirmedComplete: Number(row.net_received_confirmed_count || 0) === Number(row.approved_count || 0),
      estimatedOrganizationNet: Number(row.approved_count || 0) > 0
        && Number(row.platform_fee_unknown_count || 0) === 0
        && Number(row.processor_fee_unknown_count || 0) === 0
        ? Number(row.gross_confirmed || 0) - Number(row.platform_fee_confirmed || 0) - Number(row.processor_fee_confirmed || 0)
        : null,
      refunded: Number(row.refunded || 0), disputes: Number(row.disputes || 0),
      fundsAvailable: null,
      availability: { reportedReleaseDateCount: row.release_date_reported_count, unknownCount: row.availability_unknown_count },
    }));
    const refundResult = await db.query(
      `SELECT COALESCE(pr.currency, r.currency, 'ARS') AS currency,
        COALESCE(SUM(pr.amount) FILTER (WHERE pr.confirmation_status='confirmed'),0) AS confirmed_amount,
        COUNT(*) FILTER (WHERE pr.confirmation_status='unknown')::int AS unknown_count,
        COUNT(*) FILTER (WHERE pr.confirmation_status='confirmed')::int AS confirmed_count
       FROM payment_provider_refunds pr
       JOIN registrations_base r ON r.id=pr.registration_id AND r.organization_id=pr.organization_id
       JOIN events e ON e.id=r.event_id
       WHERE pr.organization_id=$1 AND ${conditions.join(' AND ')}
       GROUP BY COALESCE(pr.currency, r.currency, 'ARS')`, values
    );
    const refundsByCurrency = refundResult.rows.map((row) => ({
      currency: row.currency,
      confirmedAmount: Number(row.confirmed_amount || 0),
      confirmedCount: Number(row.confirmed_count || 0),
      unknownCount: Number(row.unknown_count || 0),
    }));
    const currencyWithRefunds = new Set(refundsByCurrency.filter((refund) => refund.confirmedAmount > 0 || refund.unknownCount > 0).map((refund) => String(refund.currency).toUpperCase()));
    for (const item of currencies) {
      if (currencyWithRefunds.has(String(item.currency).toUpperCase())) item.estimatedOrganizationNet = null;
    }
    res.json({ success: true, data: { currencies, refundsByCurrency, notes: { grossConfirmed: 'Pagos online aprobados registrados localmente, antes de descontar reembolsos.', platformFeeRequested: 'Comisión de marketplace pactada y solicitada al crear el checkout. No confirma que Mercado Pago la haya liquidado a IdentifiKte.', platformFeeConfirmed: 'Importe conciliado con estado confirmado; si la conciliación o el estado de reversión no son explícitos, queda desconocido.', processorFeeConfirmed: 'Importe de procesamiento informado por Mercado Pago; no es la comisión de marketplace de IdentifiKte.', estimatedOrganizationNet: 'Solo se calcula cuando cargos y comisión están confirmados y no hay reembolsos pendientes de conciliar. No es saldo de Mercado Pago.', fundsAvailable: 'Mercado Pago no ofrece aquí un saldo verificable; no se muestra como cifra confirmada.', refundsByCurrency: 'Reembolsos externos registrados; solo los que Mercado Pago confirma se suman en el importe confirmado.' } } });
  } catch (error) { next(error); }
};

const listOrganizationPaymentDisputes = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const result = await db.query(
      `SELECT d.case_type AS "caseType", d.normalized_status AS status,
              d.provider_status AS "providerStatus", d.amount, d.currency,
              d.resolution, d.last_verified_at AS "lastVerifiedAt",
              d.updated_at AS "updatedAt", e.name AS "eventName",
              r.paid_at AS "paymentDate", r.created_at AS "registrationDate"
       FROM payment_dispute_cases d
       LEFT JOIN events_base e ON e.id=d.event_id AND e.organization_id=d.organization_id
       LEFT JOIN registrations_base r ON r.id=d.registration_id AND r.organization_id=d.organization_id
       WHERE d.organization_id=$1
       ORDER BY d.updated_at DESC LIMIT 100`, [organizationId]
    );
    res.json({ success: true, data: { disputes: result.rows } });
  } catch (error) { next(error); }
};

const refreshOrganizationPayment = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const registrationId = cleanText(req.params.registrationId, 80);
    const local = await db.query(
      `SELECT r.id, r.organization_id, r.event_id, r.payment_status, r.payment_provider, r.provider_payment_id,
              r.buyer_total, r.ticket_price, r.currency, r.identifikte_fee_amount, r.processor_fee,
              r.money_release_date, e.name AS event_name
       FROM registrations_base r JOIN events_base e ON e.id = r.event_id
       WHERE r.id = $1 AND r.organization_id = $2 AND r.deleted_at IS NULL`, [registrationId, organizationId]
    );
    const registration = local.rows[0];
    if (!registration) throw new AppError('No encontramos esta operación.', 404, 'PAYMENT_NOT_FOUND');
    if (registration.payment_provider !== 'mercadopago' || !registration.provider_payment_id) {
      throw new AppError('Esta operación no tiene una referencia verificable de Mercado Pago.', 409, 'PROVIDER_PAYMENT_UNAVAILABLE');
    }
    const token = await getOrganizationAccessToken(organizationId);
    const payment = await mercadoPagoService.fetchPayment(registration.provider_payment_id, token);
    const providerOrg = payment.collector_id == null ? null : String(payment.collector_id);
    const account = await db.query('SELECT mp_user_id FROM billing_details WHERE organization_id = $1', [organizationId]);
    if (providerOrg && account.rows[0]?.mp_user_id && providerOrg !== String(account.rows[0].mp_user_id)) {
      throw new AppError('Mercado Pago devolvió una operación de otra cuenta conectada.', 409, 'PROVIDER_ACCOUNT_MISMATCH');
    }
    const amount = Number(payment.transaction_amount);
    const expected = Number(registration.buyer_total ?? registration.ticket_price ?? 0);
    const currency = String(payment.currency_id || '').toUpperCase();
    const expectedCurrency = String(registration.currency || 'ARS').toUpperCase();
    const feeDetails = Array.isArray(payment.fee_details) ? payment.fee_details : [];
    const processingFee = feeDetails.filter((fee) => String(fee.type || '').toLowerCase() === 'mercadopago_fee').reduce((sum, fee) => sum + Number(fee.amount || 0), 0);
    const netReceived = Number.isFinite(Number(payment.transaction_details?.net_received_amount)) ? Number(payment.transaction_details.net_received_amount) : null;
    const releaseDate = payment.money_release_date && !Number.isNaN(Date.parse(payment.money_release_date)) ? new Date(payment.money_release_date).toISOString() : null;
    const mismatches = [];
    if (!Number.isFinite(amount) || amount !== expected) mismatches.push('amount');
    if (currency && currency !== expectedCurrency) mismatches.push('currency');
    if (String(payment.id) !== String(registration.provider_payment_id)) mismatches.push('payment_id');
    if (mercadoPagoService.getPaymentReferenceId(payment) !== String(registration.id)) mismatches.push('external_reference');
    if (payment.metadata?.event_id && String(payment.metadata.event_id) !== String(registration.event_id)) mismatches.push('event_id');
    if (providerOrg && account.rows[0]?.mp_user_id && providerOrg !== String(account.rows[0].mp_user_id)) mismatches.push('collector_id');
    const snapshotFields = { id: String(payment.id), reference: payment.external_reference || null, status: payment.status || null, statusDetail: payment.status_detail || null, amount, currency, processingFee, netReceived, releaseDate, mismatches };
    const snapshotHash = crypto.createHash('sha256').update(JSON.stringify(snapshotFields)).digest('hex');
    await db.withTenantTransaction(organizationId, (client) => client.query(`INSERT INTO payment_provider_snapshots
      (organization_id,registration_id,provider_payment_id,external_reference,provider_status,status_detail,amount,currency,processor_fee,net_received_amount,money_release_date,checked_at,discrepancies,snapshot_hash)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),$12::jsonb,$13)
      ON CONFLICT (organization_id,provider_payment_id,snapshot_hash) DO NOTHING`,
    [organizationId, registration.id, String(payment.id), payment.external_reference ? String(payment.external_reference).slice(0,255) : null, String(payment.status || '').slice(0,40), String(payment.status_detail || '').slice(0,100), Number.isFinite(amount) ? amount : null, currency || null, feeDetails.length ? processingFee : null, netReceived, releaseDate, JSON.stringify(mismatches), snapshotHash]));
    res.json({ success: true, data: {
      registrationId: registration.id, localPaymentStatus: registration.payment_status,
      providerPaymentStatus: String(payment.status || 'unknown'), providerStatusDetail: String(payment.status_detail || ''),
      amount, currency: currency || null, matchesLocalOperation: mismatches.length === 0, mismatches,
      confirmedProcessorFee: feeDetails.length ? processingFee : null,
      confirmedNetReceived: netReceived, moneyReleaseDate: releaseDate,
      availabilityStatus: releaseDate ? 'release_date_reported_not_availability_confirmation' : 'unknown',
      paymentMethod: payment.payment_method_id || null, paymentType: payment.payment_type_id || null,
      approvedAt: payment.date_approved || null, checkedAt: new Date().toISOString(),
      diagnosis: mismatches.length ? 'La operación requiere revisión por diferencias entre IdentifiKte y Mercado Pago.' : 'Consulta verificada. El estado financiero local se actualiza por el procesamiento autenticado de notificaciones; esta consulta no fuerza cambios ni emite entradas.',
    } });
  } catch (error) { next(error); }
};

const listOrganizationCases = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const result = await db.query(
      `SELECT c.id, c.category, c.description, c.status, c.priority, c.event_id, e.name AS event_name,
              c.registration_id, c.created_at, c.updated_at,
              (SELECT COUNT(*)::int FROM financial_support_case_messages m WHERE m.case_id = c.id) AS message_count
       FROM financial_support_cases c LEFT JOIN events_base e ON e.id = c.event_id
       WHERE c.organization_id = $1 AND ($2::varchar IS NULL OR c.status = $2)
       ORDER BY c.updated_at DESC LIMIT 100`,
      [organizationId, req.query.status ? cleanText(req.query.status, 32) : null]
    );
    res.json({ success: true, data: { cases: result.rows } });
  } catch (error) { next(error); }
};

const createOrganizationCase = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const category = cleanText(req.body?.category, 40);
    const description = cleanText(req.body?.description, 4000);
    const registrationId = req.body?.registrationId ? cleanText(req.body.registrationId, 80) : null;
    if (!CATEGORIES.has(category)) throw new AppError('La categoría del caso no es válida.', 400, 'INVALID_CASE_CATEGORY');
    if (description.length < 5) throw new AppError('Contanos brevemente qué ocurrió.', 400, 'INVALID_CASE_DESCRIPTION');
    if (containsSensitivePaymentData(description)) throw new AppError('No incluyas credenciales ni datos completos de tarjetas en el caso.', 400, 'SENSITIVE_CASE_CONTENT');
    let registration = null;
    if (registrationId) {
      const result = await db.query('SELECT id, event_id FROM registrations_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [registrationId, organizationId]);
      registration = result.rows[0];
      if (!registration) throw new AppError('No encontramos esta operación en tu organización.', 404, 'PAYMENT_NOT_FOUND');
    }
    const requestedEventId = req.body?.eventId ? cleanText(req.body.eventId, 80) : null;
    if (requestedEventId && registration?.event_id && requestedEventId !== String(registration.event_id)) throw new AppError('El evento no coincide con la operación.', 400, 'CASE_EVENT_MISMATCH');
    if (requestedEventId && !registration) {
      const eventResult = await db.query('SELECT id FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL', [requestedEventId, organizationId]);
      if (!eventResult.rows[0]) throw new AppError('No encontramos este evento en tu organización.', 404, 'EVENT_NOT_FOUND');
    }
    const row = await db.withTransaction(async (client) => {
      const created = await client.query(
        `INSERT INTO financial_support_cases (organization_id, created_by, event_id, registration_id, category, description, priority)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, category, description, status, priority, event_id, registration_id, created_at, updated_at`,
        [organizationId, req.user.id, registration?.event_id || requestedEventId || null, registrationId, category, description, category === 'ticket_missing' || category === 'duplicate_charge' ? 'high' : 'normal']
      );
      const createdCase = created.rows[0];
      await client.query('INSERT INTO financial_support_case_messages (case_id, organization_id, author_id, author_role, message) VALUES ($1,$2,$3,$4,$5)', [createdCase.id, organizationId, req.user.id, 'organization', description]);
      return createdCase;
    });
    res.status(201).json({ success: true, data: { case: row } });
  } catch (error) { next(error); }
};

const getOrganizationCase = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const result = await db.query(
      `SELECT c.id, c.category, c.description, c.status, c.priority, c.event_id, e.name AS event_name,
              c.registration_id, c.created_at, c.updated_at
       FROM financial_support_cases c LEFT JOIN events_base e ON e.id = c.event_id
       WHERE c.id = $1 AND c.organization_id = $2`, [req.params.caseId, organizationId]
    );
    if (!result.rows[0]) throw new AppError('No encontramos este caso.', 404, 'CASE_NOT_FOUND');
    const messages = await db.query(`SELECT m.id,m.author_id,m.author_role,m.message,m.created_at,u.full_name AS author_name
      FROM financial_support_case_messages m LEFT JOIN users u ON u.id=m.author_id
      WHERE m.case_id=$1 AND m.organization_id=$2 ORDER BY m.created_at`, [req.params.caseId, organizationId]);
    res.json({ success: true, data: { case: result.rows[0], messages: messages.rows } });
  } catch (error) { next(error); }
};

const addOrganizationCaseMessage = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    const message = cleanText(req.body?.message, 4000);
    if (!message) throw new AppError('El mensaje no puede estar vacío.', 400, 'INVALID_CASE_MESSAGE');
    if (containsSensitivePaymentData(message)) throw new AppError('No incluyas credenciales ni datos completos de tarjetas en el mensaje.', 400, 'SENSITIVE_CASE_CONTENT');
    const owned = await db.query("SELECT id FROM financial_support_cases WHERE id = $1 AND organization_id = $2 AND status <> 'closed'", [req.params.caseId, organizationId]);
    if (!owned.rows[0]) throw new AppError('El caso no existe o está cerrado.', 404, 'CASE_NOT_FOUND');
    const result = await db.withTransaction(async (client) => {
      const caseResult = await client.query("UPDATE financial_support_cases SET status = CASE WHEN status IN ('waiting_reply','resolved') THEN 'open' ELSE status END, updated_at = NOW() WHERE id = $1 AND organization_id = $2 RETURNING event_id", [req.params.caseId, organizationId]);
      const saved = await client.query('INSERT INTO financial_support_case_messages (case_id, organization_id, author_id, author_role, message) VALUES ($1,$2,$3,$4,$5) RETURNING id, author_role, message, created_at', [req.params.caseId, organizationId, req.user.id, 'organization', message]);
      return { message: saved.rows[0], eventId: caseResult.rows[0]?.event_id };
    });
    await db.withGlobalTransaction({ actor: { type: 'worker', name: 'financial-support-notifications' }, reason: 'notify-superadmin-financial-case-message' }, (client) => notifyCaseAudience(client, { organizationId, eventId: result.eventId, caseId: req.params.caseId, messageId: result.message.id, audience: 'platform' }));
    res.status(201).json({ success: true, data: { message: result.message } });
  } catch (error) { next(error); }
};

const listSuperadminFinancialCases = async (req, res, next) => {
  try {
    const status = req.query.status ? cleanText(req.query.status, 32) : null;
    if (status && !STATUSES.has(status)) throw new AppError('Estado no válido.', 400, 'INVALID_CASE_STATUS');
    const result = await db.query(
      `SELECT c.id, c.organization_id, o.name AS organization_name, c.category, c.description, c.status, c.priority,
              c.event_id, e.name AS event_name, c.registration_id, c.created_at, c.updated_at,
              c.assigned_to, c.created_by
       FROM financial_support_cases c JOIN organizations o ON o.id = c.organization_id
       LEFT JOIN events_base e ON e.id = c.event_id
       WHERE ($1::varchar IS NULL OR c.status = $1)
       ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, c.updated_at ASC LIMIT 200`, [status]
    );
    const paymentIssues = await db.query(`SELECT s.id,s.organization_id,o.name AS organization_name,r.event_id,e.name AS event_name,
        r.id AS registration_id,r.provider_payment_id,s.status,s.attempts,s.last_error_code,s.last_checked_at,s.updated_at,
        snap.discrepancies
      FROM payment_reconciliation_state s JOIN organizations o ON o.id=s.organization_id
      JOIN registrations_base r ON r.id=s.registration_id AND r.organization_id=s.organization_id
      JOIN events_base e ON e.id=r.event_id
      LEFT JOIN LATERAL (SELECT discrepancies FROM payment_provider_snapshots p WHERE p.registration_id=r.id AND p.organization_id=r.organization_id ORDER BY checked_at DESC LIMIT 1) snap ON TRUE
      WHERE s.status IN ('discrepancy','exhausted') OR (s.status='processing' AND s.lease_until < NOW())
      ORDER BY s.updated_at DESC LIMIT 200`);
    res.json({ success: true, data: { cases: result.rows, paymentIssues: paymentIssues.rows } });
  } catch (error) { next(error); }
};

const updateSuperadminFinancialCase = async (req, res, next) => {
  try {
    const status = cleanText(req.body?.status, 32);
    if (!STATUSES.has(status)) throw new AppError('Estado no válido.', 400, 'INVALID_CASE_STATUS');
    const updatedCase = await db.withGlobalTransaction({ actor: { role: 'superadmin', id: req.user.id }, reason: 'update-financial-support-case' }, async (client) => {
      const result = await client.query('UPDATE financial_support_cases SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, organization_id, event_id, status, priority, updated_at', [status, req.params.caseId]);
      if (!result.rows[0]) throw new AppError('No encontramos este caso.', 404, 'CASE_NOT_FOUND');
      const savedMessage = await client.query('INSERT INTO financial_support_case_messages (case_id, organization_id, author_id, author_role, message) VALUES ($1,$2,$3,$4,$5) RETURNING id', [result.rows[0].id, result.rows[0].organization_id, req.user.id, 'superadmin', cleanText(req.body?.message || `Estado actualizado a ${status}.`, 4000)]);
      await notifyCaseAudience(client, { organizationId: result.rows[0].organization_id, eventId: result.rows[0].event_id, caseId: result.rows[0].id, messageId: savedMessage.rows[0]?.id, audience: 'organization', resolved: status === 'resolved' || status === 'closed' });
      return result.rows[0];
    });
    res.json({ success: true, data: { case: updatedCase } });
  } catch (error) { next(error); }
};

module.exports = { getOrganizationFinancialSummary, listOrganizationPaymentDisputes, refreshOrganizationPayment, listOrganizationCases, createOrganizationCase, getOrganizationCase, addOrganizationCaseMessage, listSuperadminFinancialCases, updateSuperadminFinancialCase };
