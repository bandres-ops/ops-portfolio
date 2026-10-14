const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const { requireAttendeeContext } = require('../auth/identityContext');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { JWT_SECRET } = require('../config/env');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('../services/emailJobQueue');
const { normalizeEmail, toOwnership, isCurrentHolder } = require('../services/registrationOwnershipService');
const { rotateRegistrationQrCode } = require('../services/registrationQrCode');
const { buildTransferDataTransition } = require('../services/registrationTransferDataPolicy');
const { maskEmail, recordTicketTransferEvent } = require('../services/ticketTransferOperationalEventService');
const { hasFeature, createFeatureUnavailableError } = require('../services/billing/featureEntitlementService');
const { listOwnedProfiles } = require('../services/attendeePortalService');

// Token expires in 48h
const TRANSFER_TOKEN_EXPIRY = '48h';

/**
 * POST /api/attendee/wallet/transfer/initiate
 * Authenticated attendee initiates a transfer.
 * Body: { ticket_id, to_email }
 */
const initiateTransfer = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    const { ticket_id, to_email } = req.body;

    if (!ticket_id || !to_email) {
      throw new AppError('ticket_id y to_email son obligatorios', 400, 'BAD_REQUEST');
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(to_email)) {
      throw new AppError('El correo destino no tiene un formato válido', 400, 'INVALID_EMAIL');
    }

    // Resolve the attendee's email
    const attendeeResult = await db.query(
      `SELECT email, full_name FROM attendees WHERE id = $1 LIMIT 1`,
      [attendeeId]
    );
    if (!attendeeResult.rows[0]) {
      throw new AppError('Asistente no encontrado', 404, 'NOT_FOUND');
    }
    const { email: fromEmail, full_name: fromName } = attendeeResult.rows[0];

    // Validate that the ticket belongs to this attendee and is transferable
    const ownedProfiles = await listOwnedProfiles(attendeeId);
    const profileIds = ownedProfiles.map((profile) => profile.id);
    if (!profileIds.length) throw new AppError('Entrada no encontrada o no te pertenece', 404, 'TICKET_NOT_FOUND');
    const identityIds = ownedProfiles.map((profile) => profile.participant_identity_id);
    const ownedRegistration = await db.withAttendeePublicTransaction(attendeeId, identityIds, (client) => client.query(
      `SELECT r.organization_id
       FROM registrations_base r
       WHERE r.id=$1 AND r.participant_profile_id=ANY($2::uuid[]) AND r.deleted_at IS NULL LIMIT 1`,
      [ticket_id, profileIds]
    ));
    const organizationId = ownedRegistration.rows[0]?.organization_id;
    if (!organizationId) throw new AppError('Entrada no encontrada o no te pertenece', 404, 'TICKET_NOT_FOUND');

    const ticket = await db.withAttendeeTenantTransaction(organizationId, attendeeId, async (client) => {
      const result = await client.query(
        `SELECT r.id,r.email,r.original_purchaser_email,r.payment_status,r.checked_in,r.event_id,
                e.organization_id,e.name AS event_name,e.start_date
         FROM registrations_base r JOIN events_base e ON e.id=r.event_id AND e.organization_id=r.organization_id
         JOIN organization_participant_profiles p ON p.id=r.participant_profile_id AND p.organization_id=r.organization_id
         JOIN participant_identities i ON i.id=p.participant_identity_id
         WHERE r.id=$1 AND i.attendee_id=$2 AND r.deleted_at IS NULL LIMIT 1`,
        [ticket_id, attendeeId]
      );
      return result.rows[0] || null;
    }, identityIds);

    if (!ticket) {
      throw new AppError('Entrada no encontrada o no te pertenece', 404, 'TICKET_NOT_FOUND');
    }
    if (!await hasFeature(ticket.organization_id, ticket.event_id, 'TICKET_TRANSFERS')) {
      throw createFeatureUnavailableError('TICKET_TRANSFERS');
    }
    const ownership = toOwnership(ticket);

    if (!isCurrentHolder(ownership, fromEmail)) {
      throw new AppError('Solo el titular actual puede transferir esta entrada', 403, 'TICKET_NOT_CURRENT_HOLDER');
    }

    if (ticket.payment_status !== 'paid') {
      throw new AppError('Solo puedes transferir entradas con pago confirmado', 400, 'TICKET_NOT_PAID');
    }

    if (ticket.checked_in) {
      throw new AppError('No puedes transferir una entrada que ya fue utilizada', 400, 'TICKET_USED');
    }

    if (to_email.toLowerCase() === fromEmail.toLowerCase()) {
      throw new AppError('No puedes transferirte una entrada a ti mismo', 400, 'SAME_EMAIL');
    }

    const transfer = await db.withAttendeeTenantTransaction(ticket.organization_id, attendeeId, async (client) => {
      const lockedTicket = await client.query(
        `SELECT r.id,r.email,r.payment_status,r.checked_in,r.event_id,r.organization_id
         FROM registrations_base r
         JOIN organization_participant_profiles p ON p.id=r.participant_profile_id AND p.organization_id=r.organization_id
         JOIN participant_identities i ON i.id=p.participant_identity_id
         WHERE r.id=$1 AND i.attendee_id=$2 AND r.deleted_at IS NULL FOR UPDATE OF r`,
        [ticket_id, attendeeId]
      );
      const currentTicket = lockedTicket.rows[0];
      if (!currentTicket || normalizeEmail(currentTicket.email) !== normalizeEmail(fromEmail)
        || currentTicket.payment_status !== 'paid' || currentTicket.checked_in) {
        throw new AppError('La entrada ya no es transferible', 409, 'TICKET_NOT_TRANSFERABLE');
      }

      await client.query(
        `UPDATE ticket_transfers SET status = 'expired'
         WHERE ticket_id = $1 AND status = 'pending' AND expires_at <= NOW()`,
        [ticket_id]
      );
      const existingTransfer = await client.query(
        `SELECT id FROM ticket_transfers WHERE ticket_id = $1 AND status = 'pending' FOR UPDATE`,
        [ticket_id]
      );
      if (existingTransfer.rows.length > 0) {
        throw new AppError('Ya existe una transferencia pendiente para esta entrada. Cancélala primero.', 409, 'TRANSFER_PENDING');
      }

      const tokenPayload = {
        transfer_type: 'ticket_transfer', ticket_id, from_email: normalizeEmail(fromEmail), to_email: normalizeEmail(to_email),
      };
      const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: TRANSFER_TOKEN_EXPIRY });
      const inserted = await client.query(
        `INSERT INTO ticket_transfers (ticket_id, organization_id, event_id, from_email, to_email, token, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'pending', NOW() + INTERVAL '48 hours')
       RETURNING id, token, expires_at`,
        [ticket_id, currentTicket.organization_id, currentTicket.event_id, fromEmail, normalizeEmail(to_email), token]
      );
      await recordTicketTransferEvent(client, {
        organizationId: currentTicket.organization_id,
        eventId: currentTicket.event_id,
        registrationId: ticket_id,
        transferId: inserted.rows[0].id,
        type: 'TICKET_TRANSFER_INITIATED',
        fromEmail,
        toEmail: normalizeEmail(to_email),
        actorType: 'ATTENDEE',
        actorId: attendeeId,
      });
      return inserted.rows[0];
    }, identityIds);
    const token = transfer.token;

    // Format date for email
    const eventDate = ticket.start_date
      ? new Date(ticket.start_date).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })
      : null;

    // Enqueue transfer email
    await enqueueEmailJob({
      client: db,
      jobType: EMAIL_JOB_TYPES.TICKET_TRANSFER,
      recipientEmail: to_email.toLowerCase(),
      payload: {
        toEmail: to_email.toLowerCase(),
        fromName: fromName,
        eventName: ticket.event_name,
        eventDate,
        eventId: ticket.event_id,
        transferToken: token,
      },
      organizationId: ticket.organization_id,
    });

    logger.info({ ticket_id, fromEmail: maskEmail(fromEmail), toEmail: maskEmail(to_email) }, 'Ticket transfer initiated');

    res.json({
      success: true,
      message: `Se envió el enlace de transferencia a ${to_email}. El destinatario tiene 48 horas para aceptar.`,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/public/transfers/accept
 * Public endpoint — validates token and changes ticket ownership.
 * Body: { token }
 */
const acceptTransferInTransaction = async (client, { token, ticketId, fromEmail, toEmail }) => {
  const normalizedFromEmail = normalizeEmail(fromEmail);
  const normalizedToEmail = normalizeEmail(toEmail);

  // Lock the transfer itself first. This prevents two concurrent accepts from
  // both observing the same pending state.
  const transferResult = await client.query(
    `SELECT id, ticket_id, from_email, to_email, status, expires_at, (expires_at <= NOW()) AS is_expired, organization_id, event_id
     FROM ticket_transfers
     WHERE token = $1
     FOR UPDATE`,
    [token]
  );
  const transfer = transferResult.rows[0];

  if (!transfer || transfer.status !== 'pending') {
    throw new AppError(
      'Esta transferencia ya fue aceptada, cancelada o expiró.',
      409,
      'TRANSFER_NOT_PENDING'
    );
  }

  if (transfer.is_expired === true || (transfer.is_expired === undefined && new Date(transfer.expires_at).getTime() <= Date.now())) {
    await client.query(`UPDATE ticket_transfers SET status = 'expired' WHERE id = $1 AND status = 'pending'`, [transfer.id]);
    throw new AppError('Esta transferencia expiró', 409, 'TRANSFER_EXPIRED');
  }

  // Bind the signed token to the persisted transfer record. The token is not
  // allowed to select a different ticket or recipient.
  if (
    String(transfer.ticket_id) !== String(ticketId)
    || String(transfer.from_email).trim().toLowerCase() !== normalizedFromEmail
    || String(transfer.to_email).trim().toLowerCase() !== normalizedToEmail
  ) {
    throw new AppError('El token de transferencia no coincide con el registro persistido', 400, 'INVALID_TOKEN');
  }

  const ticketResult = await client.query(
    `SELECT id, email, original_purchaser_email, checked_in, payment_status, event_id, organization_id, qr_code, qr_generation, additional_data, transfer_data_history
     FROM registrations
     WHERE id = $1
     FOR UPDATE`,
    [ticketId]
  );
  const ticket = ticketResult.rows[0];

  if (!ticket) {
    throw new AppError('La entrada ya no existe', 404, 'TICKET_NOT_FOUND');
  }
  if (String(ticket.email).trim().toLowerCase() !== normalizedFromEmail) {
    throw new AppError('La entrada ya no pertenece al titular original', 409, 'TRANSFER_OWNER_MISMATCH');
  }
  if (ticket.checked_in) {
    throw new AppError('Esta entrada ya fue utilizada y no puede ser transferida', 400, 'TICKET_USED');
  }
  if (ticket.payment_status !== 'paid') {
    throw new AppError('Esta entrada ya no es válida para transferencia', 400, 'TICKET_INVALID');
  }

  const ownership = toOwnership(ticket);
  const dataTransition = buildTransferDataTransition(ticket.additional_data);

  const duplicateCheck = await client.query(
    `SELECT id
     FROM registrations
     WHERE event_id = $1 AND LOWER(email) = $2 AND id <> $3
     LIMIT 1`,
    [ticket.event_id, normalizedToEmail, ticket.id]
  );
  if (duplicateCheck.rows[0]) {
    throw new AppError(
      'El destinatario ya tiene una entrada para este evento.',
      409,
      'DUPLICATE_REGISTRATION'
    );
  }

  // Keep attendee creation in the same transaction. ON CONFLICT makes
  // concurrent transfers to the same email safe without a second transaction.
  const attendeeCheck = await client.query(
    'SELECT id FROM attendees WHERE LOWER(email) = $1 FOR UPDATE',
    [normalizedToEmail]
  );
  if (attendeeCheck.rows.length === 0) {
    const salt = await bcrypt.genSalt(10);
    const randomPassword = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), salt);
    await client.query(
      `INSERT INTO attendees (email, full_name, password_hash)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING`,
      [normalizedToEmail, 'Asistente (Transferencia)', randomPassword]
    );
  }

  const updateResult = await client.query(
    `UPDATE registrations_base
     SET email = $1,
         participant_profile_id = NULL,
         additional_data = $2::jsonb,
         transfer_data_history = COALESCE(transfer_data_history, '[]'::jsonb) || $3::jsonb,
         holder_profile_status = CASE WHEN $4 THEN 'needs_completion' ELSE 'complete' END,
         updated_at = NOW()
     WHERE id = $5 AND checked_in = false AND payment_status = 'paid'
     RETURNING id`,
    [normalizedToEmail, JSON.stringify(dataTransition.currentData), JSON.stringify([{ transferId: transfer.id, holderEmail: normalizedFromEmail, data: dataTransition.historicalData, recordedAt: new Date().toISOString() }]), dataTransition.requiresProfileCompletion, ticketId]
  );

  if (updateResult.rowCount === 0) {
    throw new AppError('Transferencia abortada: Esta entrada ya no es transferible.', 409, 'TICKET_NOT_TRANSFERABLE');
  }

  // Rotate the bearer credential before accepting the transfer. It runs on
  // the same transaction client; any storage/DB failure aborts ownership.
  await rotateRegistrationQrCode(client, ticket);

  const finalizedTransfer = await client.query(
    `UPDATE ticket_transfers
     SET status = 'accepted', accepted_at = NOW()
     WHERE id = $1 AND status = 'pending'
     RETURNING id`,
    [transfer.id]
  );

  if (finalizedTransfer.rowCount === 0) {
    throw new AppError('La transferencia ya no está pendiente', 409, 'TRANSFER_NOT_PENDING');
  }

  await recordTicketTransferEvent(client, {
    organizationId: transfer.organization_id,
    eventId: transfer.event_id || ticket.event_id,
    registrationId: ticket.id,
    transferId: transfer.id,
    type: 'TICKET_TRANSFERRED',
    fromEmail: normalizedFromEmail,
    toEmail: normalizedToEmail,
    actorType: 'SYSTEM',
  });

  return {
    ticketId: ticket.id,
    fromEmail: normalizedFromEmail,
    toEmail: normalizedToEmail,
    originalPurchaserEmail: ownership.originalPurchaserEmail,
    currentHolderEmail: ownership.currentHolderEmail,
  };
};

const acceptTransfer = async (req, res, next) => {
  try {
    const { token } = req.body;

    if (!token) {
      throw new AppError('Token de transferencia requerido', 400, 'BAD_REQUEST');
    }

    // Verify JWT
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw new AppError('El enlace de transferencia es inválido o ha expirado', 400, 'INVALID_TOKEN');
    }

    if (decoded.transfer_type !== 'ticket_transfer') {
      throw new AppError('Token inválido', 400, 'INVALID_TOKEN');
    }

    const { ticket_id: ticketId, from_email: fromEmail, to_email: toEmail } = decoded;

    const acceptedTransfer = await db.withTransaction((client) => acceptTransferInTransaction(client, {
      token,
      ticketId,
      fromEmail,
      toEmail,
    }));

    logger.info(
      { ticket_id: acceptedTransfer.ticketId, from_email: maskEmail(acceptedTransfer.fromEmail), to_email: maskEmail(acceptedTransfer.toEmail) },
      'Ticket transfer accepted — ownership changed'
    );

    res.json({
      success: true,
      message: '¡Entrada aceptada! Ya aparece en tu sección de Mis Entradas.',
    });
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/attendee/wallet/transfer/cancel
 * Authenticated attendee cancels their own pending transfer.
 * Body: { ticket_id }
 */
const cancelTransfer = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    const { ticket_id } = req.body;

    if (!ticket_id) {
      throw new AppError('ticket_id es obligatorio', 400, 'BAD_REQUEST');
    }

    const ownedProfiles = await listOwnedProfiles(attendeeId);
    const profileIds = ownedProfiles.map((profile) => profile.id);
    if (!profileIds.length) throw new AppError('No se encontró una transferencia pendiente para cancelar', 404, 'NOT_FOUND');
    const identityIds = ownedProfiles.map((profile) => profile.participant_identity_id);
    const ownedRegistration = await db.withAttendeePublicTransaction(attendeeId, identityIds, (client) => client.query(
      `SELECT r.organization_id
       FROM registrations_base r
       WHERE r.id=$1 AND r.participant_profile_id=ANY($2::uuid[]) AND r.deleted_at IS NULL LIMIT 1`, [ticket_id, profileIds]
    ));
    const organizationId = ownedRegistration.rows[0]?.organization_id;
    if (!organizationId) throw new AppError('No se encontró una transferencia pendiente para cancelar', 404, 'NOT_FOUND');

    const result = await db.withAttendeeTenantTransaction(organizationId, attendeeId, async (client) => {
      const registration = await client.query(
        `SELECT email FROM registrations_base WHERE id=$1 AND organization_id=$2 AND deleted_at IS NULL FOR UPDATE`,
        [ticket_id, organizationId]
      );
      if (!registration.rows[0]) return { rows: [] };
      const pending = await client.query(
        `SELECT id, event_id, organization_id, from_email, to_email, expires_at, (expires_at <= NOW()) AS is_expired
         FROM ticket_transfers
         WHERE ticket_id = $1 AND from_email = $2 AND status = 'pending'
         FOR UPDATE`,
        [ticket_id, registration.rows[0].email]
      );
      const transfer = pending.rows[0];
      if (!transfer || transfer.is_expired === true || (transfer.is_expired === undefined && new Date(transfer.expires_at).getTime() <= Date.now())) {
        if (transfer) await client.query(`UPDATE ticket_transfers SET status = 'expired' WHERE id = $1 AND status = 'pending'`, [transfer.id]);
        return { rows: [] };
      }
      const cancelled = await client.query(
        `UPDATE ticket_transfers SET status = 'cancelled'
         WHERE id = $1 AND status = 'pending' RETURNING id`,
        [transfer.id]
      );
      if (cancelled.rowCount === 1) {
        await recordTicketTransferEvent(client, {
          organizationId: transfer.organization_id, eventId: transfer.event_id,
          registrationId: ticket_id, transferId: transfer.id,
          type: 'TICKET_TRANSFER_CANCELLED', fromEmail: transfer.from_email,
          toEmail: transfer.to_email, actorType: 'ATTENDEE', actorId: attendeeId,
        });
      }
      return cancelled;
    }, identityIds);

    if (result.rows.length === 0) {
      throw new AppError('No se encontró una transferencia pendiente para cancelar', 404, 'NOT_FOUND');
    }

    res.json({ success: true, message: 'Transferencia cancelada exitosamente.' });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/public/transfers/preview
 * Returns public info about a transfer for the accept page.
 * Body: { token }
 */
const previewTransfer = async (req, res, next) => {
  try {
    const { token } = req.body;

    if (!token) {
      throw new AppError('Token requerido', 400, 'BAD_REQUEST');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw new AppError('El enlace de transferencia es inválido o ha expirado', 400, 'INVALID_TOKEN');
    }

    if (decoded.transfer_type !== 'ticket_transfer') {
      throw new AppError('Token inválido', 400, 'INVALID_TOKEN');
    }

    const { ticket_id } = decoded;

    // Verify it's still pending
    const transferResult = await db.query(
      `SELECT status, expires_at FROM ticket_transfers WHERE token = $1 LIMIT 1`,
      [token]
    );

    if (!transferResult.rows[0]) {
      throw new AppError('Transferencia no encontrada', 404, 'NOT_FOUND');
    }

    let { status, expires_at: expiresAt } = transferResult.rows[0];
    if (status === 'pending' && new Date(expiresAt).getTime() <= Date.now()) {
      await db.query(`UPDATE ticket_transfers SET status = 'expired' WHERE token = $1 AND status = 'pending'`, [token]);
      status = 'expired';
    }

    // Fetch event info for display
    const ticketResult = await db.query(
      `SELECT r.id, e.name as event_name, e.start_date, e.location
       FROM registrations r
       JOIN events e ON r.event_id = e.id
       WHERE r.id = $1 LIMIT 1`,
      [ticket_id]
    );
    const ticket = ticketResult.rows[0];

    res.json({
      success: true,
      data: {
        status,
        expires_at: expiresAt,
        event_name: ticket?.event_name,
        event_date: ticket?.start_date,
        event_location: ticket?.location,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  initiateTransfer,
  acceptTransfer,
  acceptTransferInTransaction,
  cancelTransfer,
  previewTransfer,
};

