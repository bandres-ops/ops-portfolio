const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { ensureRegistrationQrCode } = require('../../../services/registrationQrCode');
const { queueRegistrationQrEmail } = require('../../../services/registrationEmail');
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
module.exports = { updateRegistrationEmail };
