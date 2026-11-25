const db = require('../../../config/database');
const { grossTicketValue } = require('../../../services/metricsDefinitions');
const { paidRegistration } = require('../../../services/metricsDefinitions');
const getStats = async (req, res, next) => {
  try {
    const isAdminOrOwner = ['admin', 'owner'].includes(req.user.role);
    const adminFilter = isAdminOrOwner ? `WHERE organization_id = $1` : '';
    const params = isAdminOrOwner ? [req.user.organizationId] : [];
    const adminEventFilter = isAdminOrOwner
      ? `WHERE event_id IN (SELECT id FROM events WHERE organization_id = $1)`
      : '';
    const result = await db.query(
      `
      WITH revenue_by_currency AS (
        SELECT COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          SUM(${grossTicketValue('r')}) AS amount
        FROM registrations r
        WHERE ${paidRegistration('r')} ${
        isAdminOrOwner ? 'AND r.event_id IN (SELECT id FROM events WHERE organization_id = $1)' : ''
      }
        GROUP BY 1
      )
      SELECT
        (SELECT COUNT(*) FROM events ${adminFilter}) AS active_events,
        (SELECT COUNT(*) FROM registrations ${adminEventFilter}) AS total_registrations,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(amount) FROM revenue_by_currency), 0) END AS monthly_revenue,
        (SELECT COALESCE(jsonb_agg(jsonb_build_object('currency', currency, 'amount', amount) ORDER BY currency), '[]'::jsonb) FROM revenue_by_currency) AS revenue_by_currency,
        (SELECT COUNT(*) FROM revenue_by_currency) > 1 AS mixed_currencies,
        (SELECT COUNT(*) FROM registrations r WHERE ${paidRegistration()} ${
        isAdminOrOwner ? 'AND event_id IN (SELECT id FROM events WHERE organization_id = $1)' : ''
      }) * 100.0 /
          NULLIF((SELECT COUNT(*) FROM registrations r ${adminEventFilter}), 0) AS payment_rate
    `,
      params
    );

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};
module.exports = { getStats };
