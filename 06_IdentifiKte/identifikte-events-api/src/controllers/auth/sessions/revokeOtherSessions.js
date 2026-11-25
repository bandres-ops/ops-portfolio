const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const { revokeOtherSessionsForUser } = require('../../../services/refreshSessionStore');
const revokeOtherSessions = async (req, res, next) => {
  let client;
  try {
    client = await db.pool.connect();
    if (!req.user?.id || !req.user?.familyId) {
      throw new AppError('No se pudo identificar la sesión actual', 400, 'SESSION_NOT_IDENTIFIED');
    }

    await client.query('BEGIN');
    const revokedCount = await revokeOtherSessionsForUser(client, req.user.id, req.user.familyId);
    await client.query('COMMIT');

    req.auditActor = { id: req.user.id, role: req.user.role, organizationId: req.user.organizationId };
    req.auditEntityId = req.user.id;
    req.auditDetails = { revoked_sessions: revokedCount };
    res.json({
      success: true,
      message: revokedCount === 1 ? 'Se cerró otra sesión.' : `Se cerraron ${revokedCount} sesiones.`,
      data: { revokedCount },
    });
  } catch (err) {
    await client?.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client?.release();
  }
};
module.exports = { revokeOtherSessions };
