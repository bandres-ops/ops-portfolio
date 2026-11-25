const {
  buildPlatformHealthPayload,
} = require('../../../services/superadmin/health/buildPlatformHealthPayload.js');
const {
  buildPlatformServicesHealth,
} = require('../../../services/superadmin/health/buildPlatformServicesHealth.js');
const db = require('../../../config/database');
const getPlatformHealth = async (req, res, next) => {
  try {
    const startedAt = Date.now();
    const [databaseCheck, emailCheck, paymentCheck] = await Promise.allSettled([
      db.query('SELECT 1'),
      db.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'failed' AND created_at >= NOW() - interval '24 hours') AS failed_last_24h,
          MAX(created_at) FILTER (WHERE status = 'sent') AS last_sent_at
        FROM email_logs
      `),
      db.query(`
        SELECT COUNT(*) FILTER (WHERE status = 'failed' AND created_at >= NOW() - interval '24 hours') AS failed_last_24h
        FROM payments
      `),
    ]);

    const { services } = buildPlatformServicesHealth({
      databaseCheck,
      emailCheck,
      paymentCheck,
      startedAt,
    });

    const failedNotificationsResult = await Promise.allSettled([
      db.query(`
      SELECT el.id, el.to_email, el.subject, el.provider, el.error_message, el.created_at,
        o.name AS organization_name
      FROM email_logs el
      LEFT JOIN organizations o ON o.id = el.organization_id
      WHERE el.status = 'failed' AND el.created_at >= NOW() - interval '24 hours'
      ORDER BY el.created_at DESC
      LIMIT 50
    `),
    ]);
    const failedNotifications =
      failedNotificationsResult[0].status === 'fulfilled' ? failedNotificationsResult[0].value.rows : [];

    const operational = Object.values(services).every((service) => service.operational);
    res.json(buildPlatformHealthPayload({ operational, services, failedNotifications }));
  } catch (err) {
    next(err);
  }
};
module.exports = { getPlatformHealth };
