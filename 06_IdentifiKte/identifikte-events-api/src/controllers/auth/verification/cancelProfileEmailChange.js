const { AppError } = require('../../../middleware/errorHandler');
const db = require('../../../config/database');
const { sha256 } = require('../../../services/controllerSupport/auth/sha256.js');
const cancelProfileEmailChange = async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim();
    if (!token)
      throw new AppError('El enlace de cancelación es inválido o expiró', 400, 'INVALID_EMAIL_CHANGE_TOKEN');

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(
        `UPDATE users
         SET pending_email = NULL,
             email_verification_token_hash = NULL,
             email_verification_expires_at = NULL,
             email_change_cancel_token_hash = NULL,
             email_change_cancel_expires_at = NULL,
             email_change_requested_at = NULL
         WHERE email_change_cancel_token_hash = $1
           AND email_change_cancel_expires_at > NOW()
           AND pending_email IS NOT NULL
         RETURNING id, role, organization_id`,
        [sha256(token)]
      );
      if (!result.rows[0])
        throw new AppError(
          'El enlace de cancelación es inválido, expiró o ya fue utilizado',
          400,
          'INVALID_EMAIL_CHANGE_TOKEN'
        );
      await client.query('COMMIT');
      req.auditActor = {
        id: result.rows[0].id,
        role: result.rows[0].role,
        organizationId: result.rows[0].organization_id,
      };
      req.auditEntityId = result.rows[0].id;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    res.json({
      success: true,
      message: 'El cambio de correo fue cancelado. Tu dirección actual sigue protegida.',
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { cancelProfileEmailChange };
