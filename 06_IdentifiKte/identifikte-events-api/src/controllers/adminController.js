const db = require('../config/database');
const registrationRepository = require('../repositories/RegistrationRepository');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { registrationSortFields } = require('../validation/requestSchemas');
const { ensureRegistrationQrCode } = require('../services/registrationQrCode');
const { queueRegistrationQrEmail } = require('../services/registrationEmail');
const { verifyQrPayload } = require('../services/qrCrypto');
const {
  paidRegistration,
  soldTicket,
  grossTicketValue,
  buyerTotal,
  identifiKteRevenue,
  registrationSource,
} = require('../services/metricsDefinitions');
const {
  recordManualPaymentApproval,
  recordCancellation,
  recordProviderPaymentEvent,
} = require('../services/financialLedgerService');
const { createManualRegistration } = require('../services/manualRegistrationService');
const { assertManualOperationsAllowed } = require('../services/emergencyControlService');
const { getEventAdvancedAnalytics } = require('../services/advancedAnalyticsService');
const {
  getCheckpoints: getEventCheckpointsData,
  updateCheckpoints: updateEventCheckpointsData,
  getSettings: getEventSettingsData,
  updateSettings: updateEventSettingsData,
} = require('../services/eventSettingsService');

const registrationSortColumns = registrationSortFields.reduce((acc, field) => {
  acc[field] = field;
  return acc;
}, {});

const SCANNER_QR_PREFIX = 'identifikte:';

const normalizeScannerCode = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';

  if (trimmed.toLowerCase().startsWith(SCANNER_QR_PREFIX)) {
    return trimmed.slice(SCANNER_QR_PREFIX.length).trim();
  }

  return trimmed;
};

const buildEventFromRegistrationRow = (row) => ({
  id: row.event_id,
  name: row.event_name,
  slug: row.event_slug,
  start_date: row.event_start_date,
  end_date: row.event_end_date,
  location: row.event_location,
  settings: row.event_settings,
});

// POST /api/events/:eventId/registrations/manual
const createManualRegistrationController = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const organizationId = req.user?.organizationId || req.eventAccess?.organizationId;
    const result = await createManualRegistration({
      client,
      eventId: req.params.eventId,
      organizationId,
      actorId: req.user.id,
      input: req.body,
      event: req.event,
    });
    req.auditEntityId = result.registration.id;
    req.auditDetails = {
      source: result.registration.registration_source,
      payment_method: result.registration.payment_method,
      reason: result.registration.manual_reason,
      amount: result.registration.buyer_total,
      classification: req.body.classification,
    };
    return res.status(201).json({ success: true, data: { ...result, source: result.registration.registration_source } });
  } catch (error) {
    if (error?.message?.includes('SOLD_OUT_TRIGGER')) {
      return next(new AppError('No hay cupos disponibles. El evento está lleno.', 409, 'SOLD_OUT'));
    }
    return next(error);
  } finally {
    client.release();
  }
};

// GET /api/events/:eventId/registrations
const getRegistrations = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { page = 1, limit = 50, status, search, sort = 'created_at' } = req.query;
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (safePage - 1) * safeLimit;
    const sortColumn = registrationSortColumns[sort];

    // PII restriction: staff cannot see sensitive additional_data fields.
    // Admins and superadmins have full access.
    const isStaffScope = req.eventAccess?.scope === 'staff';

    if (!sortColumn) {
      throw new AppError('Parametro sort invalido', 400, 'VALIDATION_ERROR');
    }

    const filters = { status, search, sortColumn };
    const pagination = { safeLimit, offset };

    const { total, registrations } = await registrationRepository.findRegistrationsWithFilters(
      eventId,
      filters,
      pagination,
      isStaffScope
    );

    const stats = !req.query.skipStats ? await registrationRepository.getEventRegistrationStats(eventId) : null;

    res.json({
      success: true,
      data: {
        registrations,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          pages: Math.ceil(total / safeLimit),
        },
        ...(!req.query.skipStats && { stats }),
      },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/events/:eventId/registrations/:regId/mark-paid
const markPaid = async (req, res, next) => {
  const client = await db.pool.connect();

  try {
    const { eventId, regId } = req.params;
    const { notes } = req.body;

    await client.query('BEGIN');

    const currentRegistrationResult = await client.query(
      `
        SELECT
          r.*,
          e.id AS event_id,
          e.name AS event_name,
          e.slug AS event_slug,
          e.start_date AS event_start_date,
          e.end_date AS event_end_date,
          e.location AS event_location,
          e.settings AS event_settings
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        WHERE r.id = $1 AND e.id = $2
        LIMIT 1
        FOR UPDATE
      `,
      [regId, eventId]
    );

    const currentRegistration = currentRegistrationResult.rows[0];

    if (!currentRegistration) {
      throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
    }

    // Estrategia Superior: Early Return (Short-Circuit)
    // Evita I/O innecesario, previene MVCC bloat en PostgreSQL y garantiza idempotencia absoluta
    if (currentRegistration.payment_status === 'paid') {
      await client.query('ROLLBACK');
      return res.json({
        success: true,
        data: {
          registration: currentRegistration,
          qrGenerated: false,
          qrEmailQueued: false,
          deliveryMethod: 'already_paid',
        },
      });
    }

    // Capacity check is now delegated to PostgreSQL triggers to prevent race conditions

    const result = await client.query(
      `UPDATE registrations
       SET payment_status = 'paid', paid_at = NOW(), notes = COALESCE($1, notes), updated_at = NOW(),
           approved_by = $4, approved_at = NOW(), registration_source = COALESCE(registration_source, 'manual'),
           payment_method = COALESCE(payment_method, 'other'), manual_reason = COALESCE(manual_reason, 'OTRO'),
           manual_created_by = COALESCE(manual_created_by, $4), manual_created_at = COALESCE(manual_created_at, NOW()),
           payment_provider = 'manual'
       WHERE id = $2 AND event_id = $3
       RETURNING *`,
      [notes, regId, eventId, req.user.id]
    );

    const paidRegistration = result.rows[0] || currentRegistration;
    const qrResult = await ensureRegistrationQrCode(client, paidRegistration);
    let qrEmailQueued = false;

    req.auditEntityId = paidRegistration.id;
    req.auditDetails = {
      previous_payment_status: currentRegistration.payment_status,
      next_payment_status: 'paid',
    };

    if (currentRegistration.payment_status !== 'paid' || !currentRegistration.qr_code) {
      await queueRegistrationQrEmail(
        {
          registration: {
            ...paidRegistration,
            ...currentRegistration,
            qr_code: qrResult.qrCode,
            qr_image_url: qrResult.qrImageUrl,
          },
          event: req.event,
          qrKey: qrResult.qrKey,
        },
        { client, correlationId: req.correlationId }
      );
      qrEmailQueued = true;
    }

    await assertManualOperationsAllowed(client, {
      organizationId: currentRegistration.organization_id,
      eventId,
    });

    await recordManualPaymentApproval({
      registration: paidRegistration,
      event: req.event || buildEventFromRegistrationRow(currentRegistration),
      actorId: req.user?.id,
      client,
    });

    await client.query('COMMIT');

    res.json({
      success: true,
      data: {
        registration: {
          ...paidRegistration,
          ...currentRegistration,
          qr_code: qrResult.qrCode,
          qr_image_url: qrResult.qrImageUrl,
        },
        qrGenerated: true,
        qrEmailQueued,
        deliveryMethod: 'email-queue',
      },
    });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors.
    }

    if (err?.message && err.message.includes('SOLD_OUT_TRIGGER')) {
      return next(new AppError('No hay cupos disponibles. El evento está lleno.', 409, 'SOLD_OUT'));
    }

    next(err);
  } finally {
    client.release();
  }
};

// POST /api/events/:eventId/registrations/:regId/resend-qr
const resendRegistrationQr = async (req, res, next) => {
  const client = await db.pool.connect();

  try {
    const { eventId, regId } = req.params;

    await client.query('BEGIN');

    const registrationResult = await client.query(
      `
        SELECT
          r.*,
          e.id AS event_id,
          e.name AS event_name,
          e.slug AS event_slug,
          e.start_date AS event_start_date,
          e.end_date AS event_end_date,
          e.location AS event_location,
          e.settings AS event_settings
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        WHERE r.id = $1 AND e.id = $2
        LIMIT 1
        FOR UPDATE
      `,
      [regId, eventId]
    );

    if (registrationResult.rows.length === 0) {
      throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
    }

    const registration = registrationResult.rows[0];

    if (registration.payment_status !== 'paid') {
      throw new AppError('El pago de esta inscripción no está confirmado.', 403, 'FORBIDDEN');
    }

    const qrResult = await ensureRegistrationQrCode(client, registration);

    await queueRegistrationQrEmail(
      {
        registration: {
          ...registration,
          qr_code: qrResult.qrCode,
          qr_image_url: qrResult.qrImageUrl,
        },
        event: req.event,
        qrKey: qrResult.qrKey,
      },
      { client, correlationId: req.correlationId }
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      data: {
        registration: {
          ...registration,
          qr_code: qrResult.qrCode,
          qr_image_url: qrResult.qrImageUrl,
        },
        emailQueued: true,
      },
    });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors.
    }

    next(err);
  } finally {
    client.release();
  }
};

// POST /api/events/:eventId/scanner/scan
const scanRegistration = async (req, res, next) => {


  try {
    const { eventId } = req.params;
    const { code } = req.body;
    const staffId = req.eventAccess?.staffId;
    const normalizedCode = normalizeScannerCode(code);

    if (!normalizedCode) {
      throw new AppError('Codigo QR requerido', 400, 'VALIDATION_ERROR');
    }

    // Require cryptographic verification for all QR codes
    if (!normalizedCode.startsWith('idk:v1:')) {
      throw new AppError('Formato de QR no válido o obsoleto. Se requiere código seguro (v1).', 400, 'INVALID_QR_FORMAT');
    }

    const eventResult = await db.pool.query(`
      SELECT 
        e.id, 
        e.name, 
        e.settings, 
        o.id as org_id, 
        o.name as org_name, 
        o.branding as org_branding
      FROM events e
      LEFT JOIN organizations o ON e.organization_id = o.id
      WHERE e.id = $1
    `, [eventId]);
    const eventRow = eventResult.rows[0];
    const secret = eventRow?.settings?.qr_secret;
    
    if (!secret) {
      throw new AppError('Este evento no tiene QRs válidos generados (falta qr_secret).', 400, 'MISSING_QR_SECRET');
    }
    const payload = verifyQrPayload(normalizedCode, secret);
    
    // Check event mismatch first (even if signature is invalid, because different events have different secrets!)
    if (payload && payload.eventId && payload.eventId !== eventId) {
      throw new AppError(`Codigo QR invalido: Pertenece a otro evento (QR: ${payload.eventId}, Actual: ${eventId})`, 400, 'INVALID_QR_PAYLOAD');
    }

    if (!payload || !payload.valid) {
      throw new AppError(`Codigo QR invalido o corrupto (Razón: ${payload ? payload.reason : 'Formato incorrecto'})`, 400, 'INVALID_QR_PAYLOAD');
    }
    
    const targetRegistrationId = payload.registrationId;

    // 1. Intentar actualizar de forma atómica (Happy path)
    const updateQuery = `
      UPDATE registrations
      SET checked_in = TRUE,
          checked_in_at = NOW(),
          updated_at = NOW()
      WHERE event_id = $1
        AND id = $2
        AND payment_status = 'paid'
        AND checked_in = FALSE
      RETURNING id, full_name, email, ticket_type, ticket_price, payment_status, checked_in, checked_in_at, additional_data
    `;

    const registration = await db.withTransaction(async (client) => {
      const updateResult = await client.query(
        updateQuery,
        [eventId, targetRegistrationId]
      );

      if (updateResult.rows.length === 0) return null;

      const updatedRegistration = updateResult.rows[0];

      // El check-in y su scan log se confirman juntos; si falla el log, la transacción revierte ambos.
      await client.query(
        `
          INSERT INTO scans (event_id, staff_id, registration_id, scanned_at)
          VALUES ($1, $2, $3, NOW())
        `,
        [eventId, staffId, updatedRegistration.id]
      );

      return updatedRegistration;
    });

    if (registration) {

      return res.json({
        success: true,
        data: {
          status: 'valid',
          message: 'Ingreso validado correctamente',
          code: normalizedCode,
          checkedInAt: registration.checked_in_at,
          registration: {
            id: registration.id,
            full_name: registration.full_name,
            email: registration.email,
            ticket_type: registration.ticket_type,
            ticket_price: registration.ticket_price,
            payment_status: registration.payment_status,
            checked_in: true,
            checked_in_at: registration.checked_in_at,
            additional_data: registration.additional_data,
          },
          event: {
            id: eventRow.id,
            name: eventRow.name,
            branding: {
              logoUrl: eventRow.settings?.logo_url,
              imageUrl: eventRow.settings?.coverUrl
            }
          },
          organization: {
            id: eventRow.org_id,
            name: eventRow.org_name,
            logoUrl: eventRow.org_branding?.logo_url
          }
        },
      });
    }

    // 2. Si no se actualizó, averiguamos por qué (Fallbacks lentos pero poco frecuentes)
      const getQuery = `SELECT id, full_name, email, ticket_type, ticket_price, payment_status, checked_in, checked_in_at, additional_data FROM registrations WHERE event_id = $1 AND id = $2`;
        
      const checkResult = await db.pool.query(
        getQuery,
        [eventId, targetRegistrationId]
      );

    const existingRegistration = checkResult.rows[0];

    if (!existingRegistration) {
      return res.json({
        success: true,
        data: {
          status: 'invalid',
          message: 'QR invalido o no reconocido',
          code: normalizedCode,
        },
      });
    }

    if (existingRegistration.payment_status !== 'paid') {
      let statusMessage = 'La inscripcion aun no esta paga';
      if (existingRegistration.payment_status === 'charged_back') {
        statusMessage = 'El ticket fue anulado por un contracargo fraudulento (chargeback)';
      } else if (['refunded', 'cancelled'].includes(existingRegistration.payment_status)) {
        statusMessage = 'El ticket fue cancelado o reembolsado';
      }

      return res.json({
        success: true,
        data: {
          status: 'unpaid',
          message: statusMessage,
          code: normalizedCode,
          registration: {
            id: existingRegistration.id,
            full_name: existingRegistration.full_name,
            email: existingRegistration.email,
            ticket_type: existingRegistration.ticket_type,
            ticket_price: existingRegistration.ticket_price,
            payment_status: existingRegistration.payment_status,
            checked_in: existingRegistration.checked_in,
            checked_in_at: existingRegistration.checked_in_at,
            additional_data: existingRegistration.additional_data,
          },
          event: {
            id: eventRow.id,
            name: eventRow.name,
            branding: {
              logoUrl: eventRow.settings?.logo_url,
              imageUrl: eventRow.settings?.coverUrl
            }
          },
          organization: {
            id: eventRow.org_id,
            name: eventRow.org_name,
            logoUrl: eventRow.org_branding?.logo_url
          }
        },
      });
    }

    if (existingRegistration.checked_in) {
      return res.json({
        success: true,
        data: {
          status: 'already_used',
          message: 'El QR ya fue utilizado',
          code: normalizedCode,
          registration: {
            id: existingRegistration.id,
            full_name: existingRegistration.full_name,
            email: existingRegistration.email,
            ticket_type: existingRegistration.ticket_type,
            ticket_price: existingRegistration.ticket_price,
            payment_status: existingRegistration.payment_status,
            checked_in: true,
            checked_in_at: existingRegistration.checked_in_at,
            additional_data: existingRegistration.additional_data,
          },
        },
      });
    }

    // Esto nunca debería alcanzarse
    throw new AppError('Error desconocido al validar QR', 500);
  } catch (err) {
    next(err);
  }
};

// POST /api/events/:eventId/scanner/:regId/audit-medical
const auditMedicalReveal = async (req, res, next) => {
  try {
    // El middleware de auditAction ya registró la acción, sólo devolvemos éxito
    res.json({ success: true, message: 'Acceso a información médica registrado correctamente.' });
  } catch (err) {
    next(err);
  }
};

const cancelRegistration = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const { eventId, regId } = req.params;
    
    await client.query('BEGIN');
    
    // Lock ticket for update
    const ticketResult = await client.query(
      `SELECT r.*, e.organization_id AS event_organization_id
       FROM registrations r
       INNER JOIN events e ON e.id = r.event_id
       WHERE r.id = $1 AND r.event_id = $2
       FOR UPDATE`,
      [regId, eventId]
    );
    
    if (ticketResult.rows.length === 0) {
      throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
    }
    
    const ticket = ticketResult.rows[0];
    
    if (ticket.checked_in) {
      throw new AppError('No se puede cancelar una entrada que ya ha sido utilizada (checked-in).', 409, 'TICKET_ALREADY_USED');
    }
    
    if (ticket.payment_status === 'refunded' || ticket.payment_status === 'cancelled') {
      await client.query('ROLLBACK');
      return res.json({ success: true, message: 'La inscripcion ya estaba cancelada o reembolsada' });
    }

    await client.query(
      `UPDATE registrations SET payment_status = 'refunded', updated_at = NOW() WHERE id = $1`,
      [regId]
    );

    await recordCancellation({
      registration: ticket,
      event: { id: eventId, organization_id: ticket.event_organization_id },
      client,
    });
    
    await client.query('COMMIT');
    res.json({ success: true, message: 'Inscripcion cancelada' });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
};

// DELETE /api/events/:eventId/registrations/:regId/delete
const deleteRegistration = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const result = await db.query(
      `UPDATE registrations SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND event_id = $2 RETURNING id`,
      [regId, eventId]
    );
    if (result.rowCount === 0) {
      throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');
    }
    res.json({ success: true, message: 'Inscripcion eliminada' });
  } catch (err) {
    next(err);
  }
};

// GET /api/events/:eventId/stats
const getEventStats = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ${paidRegistration()}) AS paid,
        COUNT(*) FILTER (WHERE ${soldTicket()}) AS sold,
        COUNT(*) FILTER (WHERE payment_status = 'pending') AS pending,
        COUNT(*) FILTER (WHERE payment_status = 'failed') AS failed,
        COUNT(*) FILTER (WHERE payment_status = 'refunded') AS refunded,
        COUNT(*) FILTER (WHERE payment_status IN ('cancelled', 'canceled')) AS cancelled,
        COUNT(*) FILTER (WHERE payment_status IN ('chargeback', 'charged_back')) AS chargeback,
        COUNT(*) FILTER (WHERE checked_in = true) AS checked_in,
        COUNT(*) FILTER (WHERE payment_status = 'paid' AND checked_in = false) AS pending_checkin,
        COALESCE(SUM(${grossTicketValue()}) FILTER (WHERE ${paidRegistration()}), 0) AS revenue,
        COALESCE(SUM(${grossTicketValue()}) FILTER (WHERE ${paidRegistration()}), 0) AS gross_ticket_value,
        COALESCE(SUM(${buyerTotal()}) FILTER (WHERE ${paidRegistration()}), 0) AS buyer_total,
        COALESCE(SUM(${identifiKteRevenue()}) FILTER (WHERE ${paidRegistration()}), 0) AS identifikte_revenue,
        COUNT(*) FILTER (WHERE ${paidRegistration()} AND checked_in = false) AS absent,
        (SELECT COALESCE(jsonb_object_agg(source, source_count), '{}'::jsonb)
           FROM (
             SELECT ${registrationSource('source_reg')} AS source, COUNT(*)::int AS source_count
             FROM registrations source_reg
             WHERE source_reg.event_id = $1 AND ${paidRegistration('source_reg')}
             GROUP BY 1
           ) paid_sources) AS paid_by_source,
        (SELECT COALESCE(NULLIF(settings->>'capacity', '')::integer, 0) FROM events WHERE id = $1) AS capacity,
        (SELECT COUNT(*) FROM scans WHERE event_id = $1) AS scanner_activity,
        (SELECT COALESCE(SUM(times_used), 0) FROM event_coupons WHERE event_id = $1) AS coupons_used,
        (SELECT COALESCE(jsonb_object_agg(ticket_type, sold_count), '{}'::jsonb)
           FROM (
             SELECT ticket_type, COUNT(*) AS sold_count
             FROM registrations r
             WHERE event_id = $1 AND ${soldTicket()}
             GROUP BY ticket_type
           ) sales_by_type) AS sales_by_ticket_type,
        (SELECT (settings->>'price')::numeric FROM events WHERE id = $1) AS event_price
       FROM registrations r WHERE event_id = $1`,
      [eventId]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

// POST /api/events/:eventId/registrations/:regId/refund
const refundRegistration = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const { eventId, regId } = req.params;
    await client.query('BEGIN');

    const ticketResult = await client.query(
      `SELECT r.*, e.organization_id AS event_organization_id,
              bd.mp_access_token
       FROM registrations_base r
       INNER JOIN events e ON e.id = r.event_id
       LEFT JOIN billing_details bd ON bd.organization_id = e.organization_id
       WHERE r.id = $1 AND r.event_id = $2
       FOR UPDATE`,
      [regId, eventId]
    );

    if (ticketResult.rows.length === 0) {
      throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');
    }

    const ticket = ticketResult.rows[0];
    if (ticket.payment_status === 'refunded') {
      await client.query('ROLLBACK');
      return res.json({ success: true, idempotent: true, status: 'refunded' });
    }
    if (ticket.payment_status !== 'paid') {
      throw new AppError('Solo se puede reembolsar una entrada pagada', 409, 'REFUND_REQUIRES_PAID');
    }
    if (ticket.checked_in) {
      throw new AppError('No se puede reembolsar una entrada que ya fue utilizada', 409, 'TICKET_ALREADY_USED');
    }

    const providerPaymentId = String(ticket.provider_payment_id || ticket.payment_id || '').trim();
    if (!providerPaymentId) {
      throw new AppError('La entrada no tiene un pago de Mercado Pago reembolsable', 409, 'REFUND_PAYMENT_NOT_FOUND');
    }
    if (String(ticket.payment_provider || 'mercadopago').toLowerCase() !== 'mercadopago') {
      throw new AppError('Esta entrada no fue cobrada por Mercado Pago', 409, 'REFUND_PROVIDER_UNSUPPORTED');
    }
    if (!ticket.mp_access_token) {
      throw new AppError('La cuenta de Mercado Pago de la organización no está conectada', 409, 'MP_NOT_CONNECTED');
    }

    const refund = await mercadoPagoService.createFullRefund({
      paymentId: providerPaymentId,
      tenantToken: ticket.mp_access_token,
      idempotencyKey: `registration:${regId}:full-refund`,
    });

    const updatedResult = await client.query(
      `UPDATE registrations_base
       SET payment_status = 'refunded',
           qr_code = NULL,
           qr_image_url = NULL,
           updated_at = NOW()
       WHERE id = $1 AND event_id = $2
       RETURNING *`,
      [regId, eventId]
    );

    const updatedRegistration = {
      ...updatedResult.rows[0],
      organization_id: ticket.event_organization_id,
    };
    await recordProviderPaymentEvent({
      registration: updatedRegistration,
      event: { id: eventId, organization_id: ticket.event_organization_id },
      payment: {
        id: providerPaymentId,
        status: 'refunded',
        transaction_amount: ticket.buyer_total ?? ticket.ticket_price,
        currency_id: ticket.currency || 'ARS',
      },
      providerEventId: refund.id || `refund:${regId}`,
      providerPaymentId,
      resolvedStatus: 'refunded',
      processorFee: ticket.processor_fee,
      client,
    });

    req.auditEntityId = regId;
    req.auditDetails = {
      reason: req.body.reason,
      provider_payment_id: providerPaymentId,
      amount: ticket.buyer_total ?? ticket.ticket_price,
      result: 'refunded',
    };

    await client.query('COMMIT');
    return res.json({
      success: true,
      status: 'refunded',
      refundId: refund.id || null,
      registration: updatedRegistration,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    return next(err);
  } finally {
    client.release();
  }
};

const getAdvancedEventAnalytics = async (req, res, next) => {
  try {
    const data = await getEventAdvancedAnalytics(req.params.eventId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

// GET /api/events/:eventId/settings/checkpoints
const getEventCheckpoints = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const event = await getEventCheckpointsData(db, eventId);
    res.json({ success: true, data: { checkpoints: event.checkpoints } });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/events/:eventId/settings/checkpoints
const updateEventCheckpoints = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const event = await updateEventCheckpointsData(db, eventId, req.body.checkpoints);
    res.json({ success: true, data: { checkpoints: event.checkpoints } });
  } catch (err) {
    next(err);
  }
};

const getEventSettings = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const event = await getEventSettingsData(db, eventId);
    res.json({
      success: true,
      data: {
        event,
      }
    });
  } catch (err) {
    next(err);
  }
};

const updateEventSettings = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { existingEvent, event } = await updateEventSettingsData(
      db,
      eventId,
      req.body.settings || {}
    );

    const { calculateDiff } = require('../utils/auditUtils');
    const diffConfig = [
      { field: 'settings', label: 'Configuración', ignoreIfEmpty: true }
    ];

    req.auditDetails = {
      changed_fields: calculateDiff(existingEvent, event, diffConfig),
    };

    res.json({
      success: true,
      data: event,
    });
  } catch (err) {
    next(err);
  }
};

const uploadEventLogo = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError('No se proporcionó ningún archivo', 400, 'BAD_REQUEST');
    }

    const { createStoredFile, CLASSIFICATIONS } = require('../services/storedFileService');
    await createStoredFile({
      organizationId: req.user.organizationId,
      eventId: req.params.eventId,
      storageProvider: req.file.storageProvider || (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
      objectKey: req.file.storageKey,
      classification: CLASSIFICATIONS.PUBLIC_ASSET,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      createdBy: req.user.id,
    });

    const fileUrl = req.file.publicUrl || `/uploads/${req.file.filename}`;
    
    res.json({
      success: true,
      data: {
        url: fileUrl,
      }
    });
  } catch (err) {
    next(err);
  }
};

const getEventAuditLogs = async (req, res, next) => {
  try {
    const eventId = req.params.eventId;
    const { page = 1, limit = 50, search, action, role, from, to } = req.query;
    const offset = (page - 1) * limit;

    const conditions = ['a.event_id = $1'];
    const params = [eventId];
    let idx = 2;

    if (search) {
      conditions.push(`(
        u.full_name ILIKE $${idx}
        OR u.email ILIKE $${idx}
        OR a.action ILIKE $${idx}
      )`);
      params.push(`%${search}%`);
      idx++;
    }

    if (action) {
      conditions.push(`a.action = $${idx++}`);
      params.push(action);
    }

    if (role) {
      conditions.push(`a.role = $${idx++}`);
      params.push(role);
    }

    if (from) {
      conditions.push(`a.timestamp >= $${idx++}`);
      params.push(from);
    }

    if (to) {
      conditions.push(`a.timestamp <= $${idx++}`);
      params.push(to);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await db.query(
      `SELECT COUNT(*) FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${where}`,
      params
    );

    const result = await db.query(
      `SELECT
         a.id,
         a.user_id,
         a.role,
         a.action,
         a.entity,
         a.entity_id,
         a.timestamp,
         a.details,
         u.full_name AS user_name,
         u.email AS user_email
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       ${where}
       ORDER BY a.timestamp DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: result.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count, 10),
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        totalPages: Math.ceil(parseInt(countResult.rows[0].count, 10) / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/events/:eventId/registrations/:regId/reject
const rejectRegistration = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const { notes } = req.body;

    const result = await db.query(
      `UPDATE registrations
       SET payment_status = 'failed', updated_at = NOW(), notes = COALESCE($1, notes)
       WHERE id = $2 AND event_id = $3
       RETURNING *`,
      [notes, regId, eventId]
    );

    if (result.rows.length === 0) {
      throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
    }

    req.auditEntityId = result.rows[0].id;
    req.auditDetails = { status: 'rejected' };

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/events/:eventId/registrations/:regId/email
const updateRegistrationEmail = async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const { eventId, id } = req.params;
    const regId = req.params.regId || id;
    const { email } = req.body;

    if (!email || !email.includes('@')) {
      throw new AppError('Correo inválido', 400, 'BAD_REQUEST');
    }

    await client.query('BEGIN');

    const currentResult = await client.query(
      `SELECT r.*, e.id AS event_id, e.name AS event_name, e.slug AS event_slug, 
              e.start_date AS event_start_date, e.end_date AS event_end_date, 
              e.location AS event_location, e.settings AS event_settings
       FROM registrations r
       INNER JOIN events e ON e.id = r.event_id
       WHERE r.id = $1 AND e.id = $2
       LIMIT 1 FOR UPDATE`,
      [regId, eventId]
    );

    if (currentResult.rows.length === 0) {
      throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
    }

    const currentRegistration = currentResult.rows[0];
    const oldEmail = currentRegistration.email;

    const updateResult = await client.query(
      `UPDATE registrations
       SET email = $1, updated_at = NOW()
       WHERE id = $2 AND event_id = $3
       RETURNING *`,
      [email.trim().toLowerCase(), regId, eventId]
    );

    const updatedRegistration = updateResult.rows[0];

    if (updatedRegistration.payment_status === 'paid') {
      const qrResult = await ensureRegistrationQrCode(client, updatedRegistration);
      await queueRegistrationQrEmail(
        {
          registration: {
            ...updatedRegistration,
            ...currentRegistration,
            email: updatedRegistration.email,
            qr_code: qrResult.qrCode,
            qr_image_url: qrResult.qrImageUrl,
          },
          event: req.event,
          qrKey: qrResult.qrKey,
        },
        { client, correlationId: req.correlationId }
      );
    }
    req.auditDetails = { old_email: oldEmail, new_email: email };

    await client.query('COMMIT');
    res.json({ success: true, data: updatedRegistration });
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {}
    next(err);
  } finally {
    client.release();
  }
};

module.exports = {
  createManualRegistrationController,
  rejectRegistration,
  updateRegistrationEmail,
  getRegistrations,
  markPaid,
  resendRegistrationQr,
  scanRegistration,
  cancelRegistration,
  refundRegistration,
  deleteRegistration,
  getEventStats,
  getAdvancedEventAnalytics,
  getEventCheckpoints,
  updateEventCheckpoints,
  getEventSettings,
  updateEventSettings,
  uploadEventLogo,
  auditMedicalReveal,
  getEventAuditLogs,
};
