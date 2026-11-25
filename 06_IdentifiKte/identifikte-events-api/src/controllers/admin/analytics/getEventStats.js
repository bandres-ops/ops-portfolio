const db = require('../../../config/database');
const { grossTicketValue } = require('../../../services/metricsDefinitions');
const { paidRegistration } = require('../../../services/metricsDefinitions');
const { buyerTotal } = require('../../../services/metricsDefinitions');
const { identifiKteRevenue } = require('../../../services/metricsDefinitions');
const { soldTicket } = require('../../../services/metricsDefinitions');
const { registrationSource } = require('../../../services/metricsDefinitions');
const getEventStats = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `WITH revenue_by_currency AS (
        SELECT COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          COALESCE(SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS revenue,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS buyer_total,
          COALESCE(SUM(${identifiKteRevenue('r')}) FILTER (WHERE ${paidRegistration(
        'r'
      )}), 0) AS identifikte_revenue,
          COALESCE(AVG(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration(
        'r'
      )} AND r.ticket_price IS NOT NULL), 0) AS average_ticket
        FROM registrations r JOIN events e ON e.id = r.event_id JOIN organizations o ON o.id = e.organization_id
        WHERE r.event_id = $1 AND r.deleted_at IS NULL GROUP BY 1
      )
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE ${paidRegistration()}) AS paid,
        COUNT(*) FILTER (WHERE ${soldTicket()}) AS sold,
        COUNT(*) FILTER (WHERE payment_status = 'pending') AS pending,
        COUNT(*) FILTER (WHERE payment_status = 'failed') AS failed,
        COUNT(*) FILTER (WHERE payment_status = 'refunded') AS refunded,
        COUNT(*) FILTER (WHERE payment_status IN ('cancelled', 'canceled')) AS cancelled,
        COUNT(*) FILTER (WHERE payment_status IN ('chargeback', 'charged_back')) AS chargeback,
        COUNT(*) FILTER (WHERE ${paidRegistration()} AND checked_in = true) AS checked_in,
        COUNT(*) FILTER (WHERE ${paidRegistration()} AND checked_in = false) AS pending_checkin,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(revenue) FROM revenue_by_currency), 0) END AS revenue,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(revenue) FROM revenue_by_currency), 0) END AS gross_ticket_value,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(buyer_total) FROM revenue_by_currency), 0) END AS buyer_total,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(identifikte_revenue) FROM revenue_by_currency), 0) END AS identifikte_revenue,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) = 1 THEN (SELECT currency FROM revenue_by_currency LIMIT 1) ELSE NULL END AS currency,
        (SELECT COUNT(*) FROM revenue_by_currency) > 1 AS mixed_currencies,
        (SELECT COALESCE(jsonb_agg(jsonb_build_object('currency', currency, 'revenue', revenue, 'buyer_total', buyer_total, 'identifikte_revenue', identifikte_revenue, 'average_ticket', average_ticket) ORDER BY currency), '[]'::jsonb) FROM revenue_by_currency) AS revenue_by_currency,
        CASE WHEN (SELECT COUNT(*) FROM revenue_by_currency) > 1 THEN NULL ELSE COALESCE((SELECT MAX(average_ticket) FROM revenue_by_currency), 0) END AS average_ticket,
        COUNT(*) FILTER (WHERE ${paidRegistration()} AND checked_in = false) AS absent,
        (SELECT COALESCE(jsonb_object_agg(source, source_count), '{}'::jsonb)
           FROM (
             SELECT ${registrationSource(
               'source_reg',
               'source_event'
             )} AS source, COUNT(*)::int AS source_count
             FROM registrations source_reg
             INNER JOIN events source_event ON source_event.id = source_reg.event_id
             WHERE source_reg.event_id = $1 AND source_reg.deleted_at IS NULL AND ${paidRegistration(
               'source_reg'
             )}
             GROUP BY 1
           ) paid_sources) AS paid_by_source,
        (SELECT COALESCE(NULLIF(settings->>'capacity', '')::integer, 0) FROM events WHERE id = $1) AS capacity,
        (SELECT COUNT(*) FROM scans WHERE event_id = $1) AS scanner_activity,
        (SELECT COALESCE(SUM(times_used), 0) FROM event_coupons WHERE event_id = $1) AS coupons_used,
        (SELECT COALESCE(jsonb_object_agg(ticket_type, sold_count), '{}'::jsonb)
           FROM (
             SELECT COALESCE(NULLIF(BTRIM(ticket_type), ''), 'Sin tipo') AS ticket_type, COUNT(*) AS sold_count
             FROM registrations r
             WHERE event_id = $1 AND deleted_at IS NULL AND ${soldTicket()}
             GROUP BY COALESCE(NULLIF(BTRIM(ticket_type), ''), 'Sin tipo')
           ) sales_by_type) AS sales_by_ticket_type,
        (SELECT (settings->>'price')::numeric FROM events WHERE id = $1) AS event_price
        FROM registrations r WHERE event_id = $1 AND deleted_at IS NULL`,
      [eventId]
    );
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    next(err);
  }
};
module.exports = { getEventStats };
