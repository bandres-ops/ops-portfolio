const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { getRegistrationTransfers } = require('../../../services/ticketTransferHistoryService');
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
module.exports = { getRegistrationTransfersHistory };
