const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const AttendeeRepository = require('../repositories/AttendeeRepository');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { JWT_SECRET, FRONTEND_URL } = require('../config/env');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('../services/emailJobQueue');

// Token expires in 48h
const TRANSFER_TOKEN_EXPIRY = '48h';

/**
 * POST /api/attendee/wallet/transfer/initiate
 * Authenticated attendee initiates a transfer.
 * Body: { ticket_id, to_email }
 */
const initiateTransfer = async (req, res, next) => {
  try {
    const attendeeId = req.user.id;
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
    const ticketResult = await db.query(
      `SELECT r.id, r.email, r.payment_status, r.checked_in,
              e.name as event_name, e.start_date
       FROM registrations r
       JOIN events e ON r.event_id = e.id
       WHERE r.id = $1 AND r.email = $2
       LIMIT 1`,
      [ticket_id, fromEmail]
    );

    if (!ticketResult.rows[0]) {
      throw new AppError('Entrada no encontrada o no te pertenece', 404, 'TICKET_NOT_FOUND');
    }

    const ticket = ticketResult.rows[0];

    if (ticket.payment_status !== 'paid') {
      throw new AppError('Solo puedes transferir entradas con pago confirmado', 400, 'TICKET_NOT_PAID');
    }

    if (ticket.checked_in) {
      throw new AppError('No puedes transferir una entrada que ya fue utilizada', 400, 'TICKET_USED');
    }

    if (to_email.toLowerCase() === fromEmail.toLowerCase()) {
      throw new AppError('No puedes transferirte una entrada a ti mismo', 400, 'SAME_EMAIL');
    }

    // Prevent duplicate pending transfers for the same ticket
    const existingTransfer = await db.query(
      `SELECT id FROM ticket_transfers WHERE ticket_id = $1 AND status = 'pending' LIMIT 1`,
      [ticket_id]
    );
    if (existingTransfer.rows.length > 0) {
      throw new AppError(
        'Ya existe una transferencia pendiente para esta entrada. Cancélala primero.',
        409,
        'TRANSFER_PENDING'
      );
    }

    // Generate signed transfer token
    const tokenPayload = {
      transfer_type: 'ticket_transfer',
      ticket_id,
      from_email: fromEmail,
      to_email: to_email.toLowerCase(),
    };
    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: TRANSFER_TOKEN_EXPIRY });

    // Insert transfer record
    await db.query(
      `INSERT INTO ticket_transfers (ticket_id, from_email, to_email, token, status)
       VALUES ($1, $2, $3, $4, 'pending')`,
      [ticket_id, fromEmail, to_email.toLowerCase(), token]
    );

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
        transferToken: token,
      },
    });

    logger.info({ ticket_id, fromEmail, toEmail: to_email }, 'Ticket transfer initiated');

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

    const { ticket_id, from_email, to_email } = decoded;

    // Look up the pending transfer record
    const transferResult = await db.query(
      `SELECT id FROM ticket_transfers WHERE token = $1 AND status = 'pending' LIMIT 1`,
      [token]
    );
    if (!transferResult.rows[0]) {
      throw new AppError(
        'Esta transferencia ya fue aceptada, cancelada o expiró.',
        409,
        'TRANSFER_NOT_PENDING'
      );
    }
    const transferId = transferResult.rows[0].id;

    // Execute ownership transfer atomically
    await db.query('BEGIN');
    try {
      // Verify ticket still belongs to original owner and is valid
      const ticketResult = await db.query(
        `SELECT id, checked_in, payment_status, event_id FROM registrations WHERE id = $1 FOR UPDATE`,
        [ticket_id]
      );
      const ticket = ticketResult.rows[0];

      if (!ticket) {
        throw new AppError('La entrada ya no existe', 404, 'TICKET_NOT_FOUND');
      }
      if (ticket.checked_in) {
        throw new AppError('Esta entrada ya fue utilizada y no puede ser transferida', 400, 'TICKET_USED');
      }
      if (ticket.payment_status !== 'paid') {
        throw new AppError('Esta entrada ya no es válida para transferencia', 400, 'TICKET_INVALID');
      }

      // Check if to_email already has a registration for same event (UNIQUE constraint on event_id + email)
      const duplicateCheck = await db.query(
        `SELECT id FROM registrations WHERE event_id = $1 AND email = $2 LIMIT 1`,
        [ticket.event_id, to_email]
      );
      if (duplicateCheck.rows[0]) {
        throw new AppError(
          'El destinatario ya tiene una entrada para este evento.',
          409,
          'DUPLICATE_REGISTRATION'
        );
      }

      // Ensure attendee account exists for recipient
      const attendeeCheck = await db.query('SELECT id FROM attendees WHERE email = $1', [to_email.toLowerCase().trim()]);
      if (attendeeCheck.rows.length === 0) {
        const salt = await bcrypt.genSalt(10);
        const randomPassword = await bcrypt.hash(crypto.randomBytes(16).toString('hex'), salt);
        await db.query(
          'INSERT INTO attendees (email, full_name, password_hash) VALUES ($1, $2, $3)',
          [to_email.toLowerCase().trim(), 'Asistente (Transferencia)', randomPassword]
        );
      }

      // Update ticket email (ownership transfer) atomically ensuring it wasn't used
      const updateResult = await db.query(
        `UPDATE registrations
         SET email = $1, updated_at = NOW()
         WHERE id = $2 AND checked_in = false
         RETURNING id`,
        [to_email, ticket_id]
      );

      if (updateResult.rowCount === 0) {
        throw new AppError('Transferencia abortada: Esta entrada acaba de ser utilizada en el evento.', 409, 'TICKET_USED_RACE');
      }

      // Mark transfer as accepted
      await db.query(
        `UPDATE ticket_transfers SET status = 'accepted', accepted_at = NOW() WHERE id = $1`,
        [transferId]
      );

      await db.query('COMMIT');
    } catch (txErr) {
      await db.query('ROLLBACK');
      throw txErr;
    }

    logger.info(
      { ticket_id, from_email, to_email },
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
    const attendeeId = req.user.id;
    const { ticket_id } = req.body;

    if (!ticket_id) {
      throw new AppError('ticket_id es obligatorio', 400, 'BAD_REQUEST');
    }

    const attendeeResult = await db.query(
      `SELECT email FROM attendees WHERE id = $1 LIMIT 1`,
      [attendeeId]
    );
    const fromEmail = attendeeResult.rows[0]?.email;
    if (!fromEmail) {
      throw new AppError('Asistente no encontrado', 404, 'NOT_FOUND');
    }

    const result = await db.query(
      `UPDATE ticket_transfers
       SET status = 'cancelled'
       WHERE ticket_id = $1 AND from_email = $2 AND status = 'pending'
       RETURNING id`,
      [ticket_id, fromEmail]
    );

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

    const { ticket_id, from_email, to_email } = decoded;

    // Verify it's still pending
    const transferResult = await db.query(
      `SELECT status FROM ticket_transfers WHERE token = $1 LIMIT 1`,
      [token]
    );

    if (!transferResult.rows[0]) {
      throw new AppError('Transferencia no encontrada', 404, 'NOT_FOUND');
    }

    const { status } = transferResult.rows[0];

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
        from_email,
        to_email,
        event_name: ticket?.event_name,
        event_date: ticket?.start_date,
        event_location: ticket?.location,
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { initiateTransfer, acceptTransfer, cancelTransfer, previewTransfer };

