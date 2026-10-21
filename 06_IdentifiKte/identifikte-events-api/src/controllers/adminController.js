const db = require('../config/database');
const registrationRepository = require('../repositories/RegistrationRepository');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { registrationSortFields } = require('../validation/requestSchemas');
const { ensureRegistrationQrCode } = require('../services/registrationQrCode');
const { queueRegistrationQrEmail } = require('../services/registrationEmail');
const { verifyQrPayload } = require('../services/qrCrypto');
const { resolveActiveCredential } = require('../services/participantCredentialService');
const { classifyScannerCode } = require('../services/scannerQrParser');
const {
  toAdminRegistrationDTO,
  toStaffRegistrationDTO,
  toScannerRegistrationDTO,
  toSensitiveMedicalDTO,
  toPrivilegedRegistrationDetailDTO,
} = require('../dtos/registrationDto');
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
} = require('../services/financialLedgerService');
const { createManualRegistration } = require('../services/manualRegistrationService');
const { assertManualOperationsAllowed } = require('../services/emergencyControlService');
const { getEventAdvancedAnalytics } = require('../services/advancedAnalyticsService');
const { getRegistrationTransfers } = require('../services/ticketTransferHistoryService');
const {
  recordAuditLog,
  getRequestIp,
  getRequestUserAgent,
} = require('../services/auditLogger');
const mercadoPagoService = require('../services/mercadoPagoService');
const { toAdminEventDto } = require('../dtos/eventSettingsDto');
const { observeCapacityThresholds } = require('../services/automationTriggerService');
const { getCheckpointVisitSummaries } = require('../services/checkpointVisitSummaryService');
const {
  REFUND_STATUSES,
  reserveRefund,
  finalizeRefund,
  markRefundOutcome,
  isAmbiguousRefundError,
} = require('../services/refundService');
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

const toPermanentCredentialRegistrationDTO = (registration) => ({
  id: registration.id,
  full_name: registration.full_name,
  ticket_type: registration.ticket_type,
  payment_status: registration.payment_status,
  checked_in: registration.checked_in,
  checked_in_at: registration.checked_in_at,
});

const buildScannerEventData = (eventRow) => ({
  event: {
    id: eventRow.id,
    name: eventRow.name,
    branding: { logoUrl: eventRow.settings?.logo_url, imageUrl: eventRow.settings?.coverUrl },
  },
  organization: {
    id: eventRow.org_id,
    name: eventRow.org_name,
    logoUrl: eventRow.org_branding?.logo_url,
  },
});

const scanPermanentParticipantCredential = async ({ eventId, eventRow, token, staffId, clientScanId, offlineScanTimestamp, req }) => {
  const outcome = await db.withTransaction(async (client) => {
    const credential = await resolveActiveCredential({
      client,
      organizationId: eventRow.event_org_id,
      token,
    });
    if (!credential) return { status: 'invalid', message: 'QR inválido o no reconocido' };

    if (clientScanId) {
      const previousScan = await client.query(
        `SELECT s.scanned_at, r.id, r.full_name, r.ticket_type, r.payment_status,
                r.checked_in, r.checked_in_at
         FROM scans s INNER JOIN registrations_base r ON r.id = s.registration_id
         WHERE s.event_id = $1 AND s.client_scan_id = $2 LIMIT 1`,
        [eventId, clientScanId],
      );
      if (previousScan.rows[0]) {
        return {
          status: 'valid',
          message: 'Ingreso ya sincronizado correctamente',
          idempotent: true,
          checkedInAt: previousScan.rows[0].checked_in_at,
          registration: toPermanentCredentialRegistrationDTO(previousScan.rows[0]),
        };
      }
    }

    const registrationsResult = await client.query(
      `SELECT id, full_name, ticket_type, payment_status, checked_in, checked_in_at
       FROM registrations_base
       WHERE event_id = $1 AND organization_id = $2 AND participant_profile_id = $3
         AND deleted_at IS NULL
       ORDER BY created_at ASC, id ASC
       LIMIT 2`,
       [eventId, eventRow.event_org_id, credential.participant_profile_id],
    );
    if (registrationsResult.rows.length === 0) {
      return {
        status: 'no_registration',
        message: 'Participante reconocido, pero sin inscripción para este evento',
        participant: { full_name: credential.full_name },
      };
    }
    if (registrationsResult.rows.length > 1) {
      return {
        status: 'invalid',
        message: 'No se pudo determinar una inscripción única. Contacta a la organización.',
      };
    }

    const candidate = registrationsResult.rows[0];
    if (candidate.payment_status !== 'paid') {
      return {
        status: 'unpaid',
        message: candidate.payment_status === 'charged_back'
          ? 'El ticket fue anulado por un contracargo'
          : ['refunded', 'cancelled'].includes(candidate.payment_status)
            ? 'El ticket fue cancelado o reembolsado'
            : 'La inscripción aún no está paga',
        registration: toPermanentCredentialRegistrationDTO(candidate),
      };
    }

    const updateResult = await client.query(
      `UPDATE registrations_base
       SET checked_in = TRUE,
           checked_in_at = COALESCE($5::timestamptz, NOW()),
           updated_at = NOW()
       WHERE id = $1 AND event_id = $2 AND organization_id = $3
         AND participant_profile_id = $4 AND payment_status = 'paid'
         AND checked_in = FALSE AND deleted_at IS NULL
       RETURNING id, full_name, ticket_type, payment_status, checked_in, checked_in_at`,
      [candidate.id, eventId, eventRow.event_org_id, credential.participant_profile_id, offlineScanTimestamp?.toISOString() || null],
    );

    if (updateResult.rows[0]) {
      const registration = updateResult.rows[0];
      await client.query(
        `INSERT INTO scans (event_id, staff_id, registration_id, scanned_at, client_scan_id)
         VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW()), $5)`,
        [eventId, staffId, registration.id, offlineScanTimestamp?.toISOString() || null, clientScanId || null],
      );
      return {
        status: 'valid',
        message: 'Ingreso validado correctamente',
        registration,
        credentialId: credential.credential_id,
      };
    }

    const latest = await client.query(
      `SELECT id, full_name, ticket_type, payment_status, checked_in, checked_in_at
       FROM registrations_base
       WHERE id = $1 AND event_id = $2 AND organization_id = $3
         AND participant_profile_id = $4 AND deleted_at IS NULL`,
      [candidate.id, eventId, eventRow.event_org_id, credential.participant_profile_id],
    );
    if (latest.rows[0]?.checked_in) {
      return { status: 'already_used', message: 'El QR ya fue utilizado', registration: latest.rows[0] };
    }
    return { status: 'invalid', message: 'QR inválido o no reconocido' };
  });

  const { credentialId: auditCredentialId, ...publicOutcome } = outcome;
  if (outcome.status === 'valid' && outcome.registration?.id && !outcome.idempotent) {
    req.auditEntityId = outcome.registration.id;
    req.auditDetails = {
      checkin_method: 'QR_PERMANENT',
      credential_type: 'physical',
      participant_credential_id: auditCredentialId,
    };
  }

  return {
    ...publicOutcome,
    ...(publicOutcome.registration ? { registration: toPermanentCredentialRegistrationDTO(publicOutcome.registration) } : {}),
    ...buildScannerEventData(eventRow),
  };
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
      participant_profile_id: result.participantProfile.id,
    };
    void observeCapacityThresholds({ organizationId, eventId: req.params.eventId }).catch((error) => logger.warn({ event: 'capacity_automation_observation_failed', eventId: req.params.eventId, organizationId, errorCode: error.code }));
    const responseResult = Object.fromEntries(
      Object.entries(result).filter(([key]) => key !== 'participantProfile')
    );
    responseResult.registration = Object.fromEntries(
      Object.entries(result.registration).filter(([key]) => key !== 'participant_profile_id')
    );
    return res.status(201).json({ success: true, data: { ...responseResult, source: result.registration.registration_source } });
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

    if (!sortColumn) {
      throw new AppError('Parametro sort invalido', 400, 'VALIDATION_ERROR');
    }

    const filters = { status, search, sortColumn };
    const pagination = { safeLimit, offset };

    const { total, registrations } = await registrationRepository.findRegistrationsWithFilters(
      eventId,
      filters,
      pagination
    );

    const stats = !req.query.skipStats ? await registrationRepository.getEventRegistrationStats(eventId) : null;

    res.json({
      success: true,
      data: {
        registrations: registrations.map(toAdminRegistrationDTO),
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

    // Un estado final nunca puede volver a habilitarse mediante una aprobación
    // manual: preserva la invalidez del QR y evita revivir cupos liberados.
    if (['refunded', 'cancelled', 'canceled', 'charged_back', 'chargeback', 'failed'].includes(currentRegistration.payment_status)) {
      throw new AppError('No se puede aprobar una entrada cancelada, reembolsada, rechazada o con contracargo.', 409, 'TERMINAL_REGISTRATION_STATUS');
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
      { client, correlationId: req.correlationId, resetExisting: true }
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
    const { code, clientScanId, offlineScannedAt } = req.body;
    const staffId = req.eventAccess?.staffId;
    const normalizedCode = normalizeScannerCode(code);
    const offlineScanTimestamp = offlineScannedAt ? new Date(offlineScannedAt) : null;

    if (!normalizedCode) {
      throw new AppError('Codigo QR requerido', 400, 'VALIDATION_ERROR');
    }

    if (offlineScanTimestamp && (Number.isNaN(offlineScanTimestamp.getTime())
      || offlineScanTimestamp.getTime() > Date.now() + (5 * 60 * 1000)
      || offlineScanTimestamp.getTime() < Date.now() - (48 * 60 * 60 * 1000))) {
      throw new AppError('La fecha del escaneo sin conexión no es válida.', 400, 'INVALID_OFFLINE_SCAN_TIME');
    }

    const scannerCode = classifyScannerCode(normalizedCode);
    if (scannerCode.type === 'unknown') {
      throw new AppError('Formato de QR no válido o obsoleto.', 400, 'INVALID_QR_FORMAT');
    }
    if (scannerCode.type === 'participant' && scannerCode.malformed) {
      return res.json({ success: true, data: { status: 'invalid', message: 'QR inválido o no reconocido' } });
    }

    const eventResult = await db.pool.query(`
      SELECT 
        e.id, 
        e.name, 
        e.settings, 
        o.id as org_id,
        e.organization_id as event_org_id,
        o.name as org_name, 
        o.branding as org_branding
      FROM events e
      LEFT JOIN organizations o ON e.organization_id = o.id
      WHERE e.id = $1
    `, [eventId]);
    const eventRow = eventResult.rows[0];

    if (scannerCode.type === 'participant') {
      if (!eventRow?.event_org_id) {
        return res.json({ success: true, data: { status: 'invalid', message: 'QR inválido o no reconocido' } });
      }
      const data = await scanPermanentParticipantCredential({
        eventId,
        eventRow,
        token: scannerCode.token,
        staffId,
        clientScanId,
        offlineScanTimestamp,
        req,
      });
      return res.json({ success: true, data });
    }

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

    if (clientScanId) {
      const previousScan = await db.pool.query(
        `SELECT s.scanned_at, r.id, r.full_name, r.email, r.ticket_type, r.payment_status,
                r.checked_in, r.checked_in_at
         FROM scans s INNER JOIN registrations r ON r.id = s.registration_id
         WHERE s.event_id = $1 AND s.client_scan_id = $2 LIMIT 1`,
        [eventId, clientScanId]
      );
      if (previousScan.rows[0]) {
        const prior = previousScan.rows[0];
        return res.json({ success: true, data: {
          status: 'valid', message: 'Ingreso ya sincronizado correctamente', code: normalizedCode,
          checkedInAt: prior.checked_in_at, idempotent: true, registration: toScannerRegistrationDTO(prior),
        }});
      }
    }

    // 1. Intentar actualizar de forma atómica (Happy path)
    const updateQuery = `
      UPDATE registrations
      SET checked_in = TRUE,
          checked_in_at = COALESCE($4::timestamptz, NOW()),
          updated_at = NOW()
      WHERE event_id = $1
        AND id = $2
        AND qr_code = $3
        AND payment_status = 'paid'
        AND checked_in = FALSE
      RETURNING id, full_name, email, ticket_type, ticket_price, payment_status, checked_in, checked_in_at
    `;

    const registration = await db.withTransaction(async (client) => {
      const updateResult = await client.query(
        updateQuery,
        [eventId, targetRegistrationId, normalizedCode, offlineScanTimestamp?.toISOString() || null]
      );

      if (updateResult.rows.length === 0) return null;

      const updatedRegistration = updateResult.rows[0];

      // El check-in y su scan log se confirman juntos; si falla el log, la transacción revierte ambos.
      await client.query(
        `
          INSERT INTO scans (event_id, staff_id, registration_id, scanned_at, client_scan_id)
          VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW()), $5)
        `,
        [eventId, staffId, updatedRegistration.id, offlineScanTimestamp?.toISOString() || null, clientScanId || null]
      );

      return updatedRegistration;
    });

    if (registration) {
      req.auditEntityId = registration.id;
      req.auditDetails = {
        registration_name: registration.full_name,
        ticket_type: registration.ticket_type,
        checkin_method: 'QR',
      };

      return res.json({
        success: true,
        data: {
          status: 'valid',
          message: 'Ingreso validado correctamente',
          code: normalizedCode,
          checkedInAt: registration.checked_in_at,
          registration: toScannerRegistrationDTO(registration),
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
      const getQuery = `SELECT id, full_name, email, ticket_type, ticket_price, payment_status, checked_in, checked_in_at, qr_code FROM registrations WHERE event_id = $1 AND id = $2`;
        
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

    if (existingRegistration.qr_code !== normalizedCode) {
      return res.json({
        success: true,
        data: { status: 'invalid', message: 'El QR ya no es válido; solicita el código vigente.', code: normalizedCode },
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
          registration: toScannerRegistrationDTO(existingRegistration),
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
          registration: toScannerRegistrationDTO(existingRegistration),
        },
      });
    }

    // Esto nunca debería alcanzarse
    throw new AppError('Error desconocido al validar QR', 500);
  } catch (err) {
    next(err);
  }
};

// GET /api/events/:eventId/scanner/offline-cache
// Only the minimum data required for local QR validation is sent to the
// encrypted mobile cache; contact and medical information are never included.
const getOfflineScannerCache = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const requestedOffset = Number.parseInt(req.query.offset, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const offset = Number.isFinite(requestedOffset) ? Math.max(0, requestedOffset) : 0;
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 1000) : 1000;
    const result = await db.pool.query(
      `SELECT id, qr_code, full_name, ticket_type, checked_in, checked_in_at
       FROM registrations
       WHERE event_id = $1 AND payment_status = 'paid' AND qr_code IS NOT NULL
       ORDER BY id ASC
       LIMIT $2 OFFSET $3`,
      [eventId, limit + 1, offset]
    );
    const hasMore = result.rows.length > limit;
    const records = result.rows.slice(0, limit).map((registration) => ({
      registrationId: registration.id,
      code: registration.qr_code,
      fullName: registration.full_name,
      ticketType: typeof registration.ticket_type === 'string'
        ? registration.ticket_type
        : registration.ticket_type?.name || registration.ticket_type?.label || null,
      checkedIn: Boolean(registration.checked_in),
      checkedInAt: registration.checked_in_at,
    }));
    res.json({ success: true, data: { records, nextOffset: hasMore ? offset + records.length : null } });
  } catch (err) {
    next(err);
  }
};

// POST /api/events/:eventId/scanner/:regId/audit-medical
const auditMedicalReveal = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const result = await db.query(
      `SELECT id, additional_data FROM registrations WHERE id = $1 AND event_id = $2 LIMIT 1`,
      [regId, eventId]
    );
    if (!result.rows[0]) throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');
    res.json({ success: true, data: toSensitiveMedicalDTO(result.rows[0]) });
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
      `WITH revenue_by_currency AS (
        SELECT COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          COALESCE(SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS revenue,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS buyer_total,
          COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS identifikte_revenue,
          COALESCE(AVG(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')} AND r.ticket_price IS NOT NULL), 0) AS average_ticket
        FROM registrations r JOIN events e ON e.id = r.event_id JOIN organizations o ON o.id = e.organization_id
        WHERE r.event_id = $1 AND r.deleted_at IS NULL GROUP BY 1
      )
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ${paidRegistration()}) AS paid,
        COUNT(*) FILTER (WHERE ${soldTicket()}) AS sold,
        COUNT(*) FILTER (WHERE payment_status = 'pending') AS pending,
        COUNT(*) FILTER (WHERE payment_status = 'failed') AS failed,
        COUNT(*) FILTER (WHERE payment_status = 'refunded') AS refunded,
        COUNT(*) FILTER (WHERE payment_status IN ('cancelled', 'canceled')) AS cancelled,
        COUNT(*) FILTER (WHERE payment_status IN ('chargeback', 'charged_back')) AS chargeback,
        COUNT(*) FILTER (WHERE ${paidRegistration()} AND checked_in = true) AS checked_in,
        COUNT(*) FILTER (WHERE ${paidRegistration()} AND checked_in = false) AS pending_checkin,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(revenue) FROM revenue_by_currency), 0) END AS revenue,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(revenue) FROM revenue_by_currency), 0) END AS gross_ticket_value,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(buyer_total) FROM revenue_by_currency), 0) END AS buyer_total,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(identifikte_revenue) FROM revenue_by_currency), 0) END AS identifikte_revenue,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) = 1 THEN (SELECT currency FROM revenue_by_currency LIMIT 1) ELSE NULL END AS currency,
        (SELECT COUNT(*) FROM revenue_by_currency) > 1 AS mixed_currencies,
        (SELECT COALESCE(jsonb_agg(jsonb_build_object('currency', currency, 'revenue', revenue, 'buyer_total', buyer_total, 'identifikte_revenue', identifikte_revenue, 'average_ticket', average_ticket) ORDER BY currency), '[]'::jsonb) FROM revenue_by_currency) AS revenue_by_currency,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(average_ticket) FROM revenue_by_currency), 0) END AS average_ticket,
        COUNT(*) FILTER (WHERE ${paidRegistration()} AND checked_in = false) AS absent,
        (SELECT COALESCE(jsonb_object_agg(source, source_count), '{}'::jsonb)
           FROM (
             SELECT ${registrationSource('source_reg', 'source_event')} AS source, COUNT(*)::int AS source_count
             FROM registrations source_reg
             INNER JOIN events source_event ON source_event.id = source_reg.event_id
             WHERE source_reg.event_id = $1 AND source_reg.deleted_at IS NULL AND ${paidRegistration('source_reg')}
             GROUP BY 1
           ) paid_sources) AS paid_by_source,
        (SELECT COALESCE(NULLIF(settings->>'capacity', '')::integer, 0) FROM events WHERE id = $1) AS capacity,
        (SELECT COUNT(*) FROM scans WHERE event_id = $1) AS scanner_activity,
        (SELECT COALESCE(SUM(times_used), 0) FROM event_coupons WHERE event_id = $1) AS coupons_used,
        (SELECT COALESCE(jsonb_object_agg(ticket_type, sold_count), '{}'::jsonb)
           FROM (
             SELECT COALESCE(NULLIF(BTRIM(ticket_type), ''), 'Sin tipo') AS ticket_type, COUNT(*) AS sold_count
             FROM registrations r
             WHERE event_id = $1 AND deleted_at IS NULL AND ${soldTicket()}
             GROUP BY COALESCE(NULLIF(BTRIM(ticket_type), ''), 'Sin tipo')
           ) sales_by_type) AS sales_by_ticket_type,
        (SELECT (settings->>'price')::numeric FROM events WHERE id = $1) AS event_price
        FROM registrations r WHERE event_id = $1 AND deleted_at IS NULL`,
      [eventId]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};

const getRegistrationDetail = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const result = await db.query(
      `SELECT r.id, r.participant_profile_id, r.additional_data, r.payment_method, r.payment_provider,
              r.registration_source, r.provider_payment_id, r.provider_preference_id,
              r.buyer_total
       FROM registrations r
       WHERE r.id = $1 AND r.event_id = $2
       LIMIT 1`,
      [regId, eventId]
    );

    if (!result.rows[0]) throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');
    return res.json({ success: true, data: toPrivilegedRegistrationDetailDTO(result.rows[0]) });
  } catch (error) {
    return next(error);
  }
};

// POST /api/events/:eventId/registrations/:regId/refund
const refundRegistration = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const reservation = await reserveRefund({
      eventId,
      registrationId: regId,
      actorId: req.user?.id,
      reason: req.body.reason,
    });

    if (reservation.refundRequest) {
      logger.info({
        event: 'refund_requested',
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId || reservation.ticket.provider_payment_id || reservation.ticket.payment_id,
        refundRequestId: reservation.refundRequest.request_id,
        status: reservation.status,
      });
    }

    if (reservation.idempotent || reservation.status === 'refunded') {
      return res.json({ success: true, idempotent: true, status: 'refunded' });
    }
    if (reservation.pending) {
      // A previous request may have reached Mercado Pago and crashed before
      // local finalization. Query the provider on a later retry, but never
      // submit another refund while the durable request is active.
      if (reservation.providerPaymentId && reservation.tenantToken) {
        try {
          const providerPayment = await mercadoPagoService.fetchPayment(
            reservation.providerPaymentId,
            reservation.tenantToken
          );
          if (mercadoPagoService.mapMercadoPagoStatus(providerPayment.status) === 'refunded') {
            const recovered = await finalizeRefund({
              eventId,
              registrationId: regId,
              organizationId: reservation.ticket.event_organization_id,
              providerPaymentId: reservation.providerPaymentId,
              refund: {},
            });
            return res.json({
              success: true,
              status: recovered.status,
              idempotent: true,
              refundId: recovered.refundId || null,
              registration: recovered.registration,
            });
          }
        } catch (error) {
          logger.warn({
            event: 'refund_reconciliation_lookup_failed',
            registrationId: regId,
            organizationId: reservation.ticket.event_organization_id,
            providerPaymentId: reservation.providerPaymentId,
            refundRequestId: reservation.refundRequest?.request_id || null,
            errorCode: error.code,
          });
        }
      }
      return res.status(202).json({
        success: true,
        status: reservation.status,
        refundRequestId: reservation.refundRequest?.request_id || null,
      });
    }
    if (reservation.failed) {
      return res.status(reservation.failed ? 409 : 202).json({
        success: false,
        status: reservation.status,
        refundRequestId: reservation.refundRequest?.request_id || null,
      });
    }

    let refund;
    try {
      // Deliberately outside every database transaction. The durable pending
      // marker and stable provider idempotency key were committed above.
      logger.info({
        event: 'refund_provider_call_started',
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId,
        refundRequestId: reservation.refundRequest.request_id,
      });
      refund = await mercadoPagoService.createFullRefund({
        paymentId: reservation.providerPaymentId,
        tenantToken: reservation.tenantToken,
        idempotencyKey: reservation.refundRequest.idempotency_key,
      });
      logger.info({
        event: 'refund_provider_confirmed',
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId,
        providerRefundId: refund.id || null,
        refundRequestId: reservation.refundRequest.request_id,
      });
    } catch (error) {
      const outcome = isAmbiguousRefundError(error)
        ? REFUND_STATUSES.REQUIRES_RECONCILIATION
        : REFUND_STATUSES.FAILED;
      await markRefundOutcome({
        eventId,
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        status: outcome,
        errorCode: error.code,
      });

      logger.warn({
        event: outcome === REFUND_STATUSES.REQUIRES_RECONCILIATION
          ? 'refund_reconciliation_required'
          : 'refund_failed',
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId,
        refundRequestId: reservation.refundRequest.request_id,
        errorCode: error.code,
      });

      if (outcome === REFUND_STATUSES.REQUIRES_RECONCILIATION) {
        return res.status(202).json({
          success: true,
          status: outcome,
          refundRequestId: reservation.refundRequest.request_id,
        });
      }
      return next(error);
    }

    let finalized;
    try {
      finalized = await finalizeRefund({
        eventId,
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        providerPaymentId: reservation.providerPaymentId,
        refund,
      });
    } catch (error) {
      // The provider already confirmed the operation. Preserve that fact in a
      // short, separate transaction so a crash/DB error cannot cause a blind
      // second provider call on the next request.
      await markRefundOutcome({
        eventId,
        registrationId: regId,
        organizationId: reservation.ticket.event_organization_id,
        status: REFUND_STATUSES.PROVIDER_CONFIRMED,
        providerRefundId: refund.id || null,
      }).catch(() => {});
      return next(error);
    }

    logger.info({
      event: 'refund_completed',
      registrationId: regId,
      organizationId: reservation.ticket.event_organization_id,
      providerPaymentId: reservation.providerPaymentId,
      providerRefundId: refund.id || null,
      refundRequestId: reservation.refundRequest.request_id,
    });

    req.auditEntityId = regId;
    req.auditDetails = {
      reason: reservation.refundRequest.reason,
      provider_payment_id: reservation.providerPaymentId,
      provider_refund_id: refund.id || null,
      amount: reservation.ticket.buyer_total ?? reservation.ticket.ticket_price,
      result: 'refunded',
    };

    return res.json({
      success: true,
      status: finalized.status,
      refundId: finalized.refundId || null,
      registration: finalized.registration,
    });
  } catch (err) {
    return next(err);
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
    const visitSummaries = await getCheckpointVisitSummaries(db, eventId);
    const checkpoints = event.checkpoints.map((checkpoint) => ({
      ...checkpoint,
      crossings: visitSummaries.get(String(checkpoint.id)) || [],
    }));
    res.json({ success: true, data: { checkpoints } });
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
    const canManagePayments = ['owner', 'superadmin', 'saas_owner'].includes(req.user?.role);
    res.json({
      success: true,
      data: {
        event: toAdminEventDto(event, { canManagePayments }),
      }
    });
  } catch (err) {
    next(err);
  }
};

const updateEventSettings = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const canManagePayments = ['owner', 'superadmin', 'saas_owner'].includes(req.user?.role);
    const { existingEvent, event } = await updateEventSettingsData(
      db,
      eventId,
      req.body.settings || {},
      { canManagePayments }
    );

    const { calculateDiff } = require('../utils/auditUtils');
    const diffConfig = [
      { field: 'settings', label: 'Configuración', ignoreIfEmpty: true }
    ];

    req.auditDetails = {
      changed_fields: calculateDiff(
        toAdminEventDto(existingEvent, { canManagePayments }),
        toAdminEventDto(event, { canManagePayments }),
        diffConfig
      ),
    };
    if (Object.prototype.hasOwnProperty.call(req.body.settings || {}, 'capacity')) {
      void observeCapacityThresholds({ organizationId: event.organization_id, eventId }).catch((error) => logger.warn({ event: 'capacity_automation_observation_failed', eventId, organizationId: event.organization_id, errorCode: error.code }));
    }

    res.json({
      success: true,
      data: toAdminEventDto(event, { canManagePayments }),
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
    req.file.storagePersisted = true;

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
         u.email AS user_email,
         r.full_name AS registration_name,
         r.ticket_type AS registration_ticket_type
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN registrations r ON r.id = a.entity_id AND r.event_id = a.event_id AND a.entity = 'registration'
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

const REGISTRATION_HISTORY_ACTION_LABELS = Object.freeze({
  create_manual_registration: 'Entrada creada manualmente',
  mark_paid: 'Pago aprobado',
  checkin_qr: 'Check-in',
  refund_registration: 'Reembolso solicitado',
  reject_registration: 'Entrada rechazada',
  update_registration_email: 'Datos de contacto actualizados',
});

const toRegistrationHistoryEvent = (row) => {
  const reason = row.action === 'reject_registration'
    ? (row.details?.reason || row.registration_notes || null)
    : null;
  return {
    id: row.id,
    type: row.action,
    label: REGISTRATION_HISTORY_ACTION_LABELS[row.action],
    timestamp: row.timestamp,
    actor: row.actor || null,
    details: reason ? { reason } : undefined,
  };
};

// Registration history is intentionally narrower than the event audit log.
// It exposes only whitelisted, registration-relevant events and no raw details.
const getRegistrationHistory = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const registration = await db.query(
      `SELECT id, payment_status, notes, updated_at
       FROM registrations
       WHERE id = $1 AND event_id = $2
       LIMIT 1`,
      [regId, eventId]
    );

    if (registration.rows.length === 0) {
      throw new AppError('InscripciÃ³n no encontrada', 404, 'NOT_FOUND');
    }

    const allowedActions = Object.keys(REGISTRATION_HISTORY_ACTION_LABELS);
    const [auditOutcome, transferOutcome] = await Promise.allSettled([
      db.query(
      `SELECT a.id, a.action, a.timestamp, a.details, r.notes AS registration_notes, u.full_name AS actor
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN registrations r ON r.id = a.entity_id AND r.event_id = a.event_id
       WHERE a.event_id = $1
         AND a.entity = 'registration'
         AND a.entity_id = $2
         AND a.action = ANY($3::text[])
       ORDER BY a.timestamp ASC`,
        [eventId, regId, allowedActions]
      ),
      getRegistrationTransfers({ eventId, registrationId: regId }),
    ]);

    const auditEvents = auditOutcome.status === 'fulfilled'
      ? auditOutcome.value.rows.map(toRegistrationHistoryEvent)
      : [];
    const currentRegistration = registration.rows[0];
    const savedRejectionReason = typeof currentRegistration.notes === 'string'
      ? currentRegistration.notes.trim()
      : '';
    // Rejections made before audit tracking was made synchronous still need a
    // clear, useful record in the registration timeline. Limit this fallback
    // to records with an explicit rejection reason so provider payment errors
    // are never presented as an administrative rejection.
    const rejectionFallback = currentRegistration.payment_status === 'failed'
      && savedRejectionReason
      && !auditEvents.some((event) => event.type === 'reject_registration')
      ? [{
        id: `rejection-${currentRegistration.id}`,
        type: 'reject_registration',
        label: REGISTRATION_HISTORY_ACTION_LABELS.reject_registration,
        timestamp: currentRegistration.updated_at,
        details: { reason: savedRejectionReason },
      }]
      : [];
    const transferHistory = transferOutcome.status === 'fulfilled' ? transferOutcome.value : [];
    const transferEvents = transferHistory.map((transfer) => ({
      id: `transfer-${transfer.id}`,
      type: `ticket_transfer_${transfer.status}`,
      label: transfer.label,
      timestamp: transfer.completed_at || transfer.created_at,
      details: {
        from: transfer.from.email,
        to: transfer.to.email,
        status: transfer.status,
      },
    }));

    res.json({
      success: true,
      data: [...auditEvents, ...rejectionFallback, ...transferEvents].sort((left, right) => (
        new Date(left.timestamp) - new Date(right.timestamp)
      )),
      warnings: [
        ...(auditOutcome.status === 'rejected' ? ['AUDIT_HISTORY_UNAVAILABLE'] : []),
        ...(transferOutcome.status === 'rejected' ? ['TRANSFER_HISTORY_UNAVAILABLE'] : []),
      ],
    });
  } catch (error) {
    next(error);
  }
};

// Dedicated transfer history endpoint. It never exposes the signed token or
// raw audit metadata and is scoped by both event and registration.
const getRegistrationTransfersHistory = async (req, res, next) => {
  try {
    const { eventId, regId } = req.params;
    const registration = await db.query(
      `SELECT id FROM registrations_base WHERE id = $1 AND event_id = $2 LIMIT 1`,
      [regId, eventId]
    );
    if (registration.rows.length === 0) {
      throw new AppError('Inscripción no encontrada', 404, 'NOT_FOUND');
    }

    const transfers = await getRegistrationTransfers({ eventId, registrationId: regId });
    res.json({ success: true, data: transfers });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/events/:eventId/registrations/:regId/reject
const rejectRegistration = async (req, res, next) => {
  try {
    const { eventId, regId: routeRegistrationId, id: legacyRegistrationId } = req.params;
    const regId = routeRegistrationId || legacyRegistrationId;
    const { notes } = req.body;

    const result = await db.withTransaction(async (client) => {
      const updated = await client.query(
        `UPDATE registrations
         SET payment_status = 'failed', updated_at = NOW(), notes = COALESCE($1, notes)
         WHERE id = $2 AND event_id = $3
         RETURNING *`,
        [notes, regId, eventId]
      );

      if (updated.rows.length === 0) {
        throw new AppError('Inscripcion no encontrada', 404, 'NOT_FOUND');
      }

      const rejectionDetails = {
        status: 'rejected',
        registration_name: updated.rows[0].full_name,
        ticket_type: updated.rows[0].ticket_type,
        reason: typeof notes === 'string' && notes.trim() ? notes.trim() : null,
      };

      // A rejection and its reason belong to the same business operation. If
      // either write fails, neither is persisted.
      await recordAuditLog({
        userId: req.user?.id || null,
        role: req.user?.role || null,
        action: 'reject_registration',
        entity: 'registration',
        entityId: updated.rows[0].id,
        eventId,
        organizationId: req.user?.organizationId || null,
        ip: getRequestIp(req),
        userAgent: getRequestUserAgent(req),
        details: rejectionDetails,
        client,
      });

      return updated;
    });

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
  getRegistrationDetail,
  markPaid,
  resendRegistrationQr,
  scanRegistration,
  getOfflineScannerCache,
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
  getRegistrationHistory,
  getRegistrationTransfersHistory,
  REGISTRATION_HISTORY_ACTION_LABELS,
  toRegistrationHistoryEvent,
};
