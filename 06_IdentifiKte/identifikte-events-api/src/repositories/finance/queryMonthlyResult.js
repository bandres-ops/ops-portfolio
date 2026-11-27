const db = require('../../config/database');
const { buyerTotal } = require('../../services/metricsDefinitions');
const { paidRegistration } = require('../../services/metricsDefinitions');
const { registrationSource } = require('../../services/metricsDefinitions');
const queryMonthlyResult = ({ confirmedMarketplaceFee, organizationWhere, params }) =>
  db.query(
    `
        WITH months AS (
          SELECT generate_series(date_trunc('month', $1::timestamp), date_trunc('month', $2::timestamp), interval '1 month') AS month_start
        ), monthly_data AS (
          SELECT
            date_trunc('month', COALESCE(r.paid_at, r.created_at)) AS month_start,
            COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
            COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS volume,
            COALESCE(SUM(provider_fee.marketplace_fee_confirmed - COALESCE(provider_fee.marketplace_fee_reversed,0)) FILTER (
              WHERE ${paidRegistration('r')} AND ${registrationSource('r', 'e')} = 'provider'
                AND ${confirmedMarketplaceFee()}), 0) AS commissions
          FROM registrations r
          INNER JOIN events e ON e.id = r.event_id
          INNER JOIN organizations o ON o.id = e.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          LEFT JOIN LATERAL (
            SELECT s.provider_status, s.marketplace_fee_confirmed, s.marketplace_fee_reversed, s.marketplace_fee_status, s.discrepancies
            FROM payment_provider_snapshots s WHERE s.registration_id=r.id AND s.organization_id=o.id
            ORDER BY s.checked_at DESC LIMIT 1
          ) provider_fee ON TRUE
          WHERE ${organizationWhere}
            AND COALESCE(r.paid_at, r.created_at) >= $1
            AND COALESCE(r.paid_at, r.created_at) < $2
          GROUP BY 1, 2
        )
        SELECT m.month_start, d.currency, COALESCE(d.volume, 0) AS volume, COALESCE(d.commissions, 0) AS commissions
        FROM months m
        LEFT JOIN monthly_data d ON d.month_start = m.month_start
        ORDER BY m.month_start, d.currency
      `,
    params
  );
module.exports = { queryMonthlyResult };
