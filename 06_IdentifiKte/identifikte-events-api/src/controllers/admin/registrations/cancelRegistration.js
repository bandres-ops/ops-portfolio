const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { recordCancellation } = require('../../../services/financialLedgerService');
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
      throw new AppError(
        'No se puede cancelar una entrada que ya ha sido utilizada (checked-in).',
        409,
        'TICKET_ALREADY_USED'
      );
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
module.exports = { cancelRegistration };
