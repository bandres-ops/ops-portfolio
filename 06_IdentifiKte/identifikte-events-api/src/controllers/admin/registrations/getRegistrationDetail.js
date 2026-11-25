const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { toPrivilegedRegistrationDetailDTO } = require('../../../dtos/registrationDto');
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
module.exports = { getRegistrationDetail };
