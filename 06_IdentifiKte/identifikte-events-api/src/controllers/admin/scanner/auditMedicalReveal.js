const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { toSensitiveMedicalDTO } = require('../../../dtos/registrationDto');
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
module.exports = { auditMedicalReveal };
