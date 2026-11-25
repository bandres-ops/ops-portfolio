const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { ensureRegistrationQrCode } = require('../../../services/registrationQrCode');
const { queueRegistrationQrEmail } = require('../../../services/registrationEmail');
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
module.exports = { resendRegistrationQr };
