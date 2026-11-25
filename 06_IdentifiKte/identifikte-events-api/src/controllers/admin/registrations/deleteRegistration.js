const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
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
module.exports = { deleteRegistration };
