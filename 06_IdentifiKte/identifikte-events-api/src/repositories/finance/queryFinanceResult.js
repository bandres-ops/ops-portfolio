const db = require('../../config/database');
const { paidRegistration } = require('../../services/metricsDefinitions');
const { registrationSource } = require('../../services/metricsDefinitions');
const { buyerTotal } = require('../../services/metricsDefinitions');
const { soldTicket } = require('../../services/metricsDefinitions');
const queryFinanceResult = ({ confirmedMarketplaceFee, organizationWhere, params }) =>
  db.query(
    `
        SELECT
          COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          COALESCE(SUM(provider_fee.marketplace_fee_confirmed - COALESCE(provider_fee.marketplace_fee_reversed,0)) FILTER (
            WHERE ${paidRegistration('r')} AND ${registrationSource('r', 'e')} = 'provider'
              AND ${confirmedMarketplaceFee()}
              AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          ), 0) AS commissions_collected,
          COUNT(*) FILTER (WHERE ${paidRegistration('r')} AND ${registrationSource('r', 'e')} = 'provider'
            AND ${confirmedMarketplaceFee()}
            AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2) AS commissions_collected_count,
          COUNT(*) FILTER (WHERE ${paidRegistration('r')} AND ${registrationSource('r', 'e')} = 'provider'
            AND NOT COALESCE(${confirmedMarketplaceFee()}, FALSE)
            AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2) AS commissions_collected_unknown_count,
          COALESCE(SUM(provider_fee.marketplace_fee_confirmed - COALESCE(provider_fee.marketplace_fee_reversed,0)) FILTER (
            WHERE ${paidRegistration('r')} AND ${registrationSource('r', 'e')} = 'provider'
              AND ${confirmedMarketplaceFee()}
              AND COALESCE(r.paid_at, r.created_at) >= $3 AND COALESCE(r.paid_at, r.created_at) < $1
          ), 0) AS previous_commissions_collected,
          COALESCE(SUM(r.identifikte_fee_amount) FILTER (
            WHERE r.payment_status = 'pending' AND r.identifikte_fee_amount IS NOT NULL
              AND ${registrationSource('r', 'e')} = 'provider' AND r.created_at >= $1 AND r.created_at < $2
          ), 0) AS commissions_pending,
          COALESCE(SUM(r.identifikte_fee_amount) FILTER (
            WHERE r.payment_status = 'pending' AND r.identifikte_fee_amount IS NOT NULL
              AND ${registrationSource('r', 'e')} = 'provider' AND r.created_at >= $3 AND r.created_at < $1
          ), 0) AS previous_commissions_pending,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (
            WHERE ${paidRegistration(
              'r'
            )} AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          ), 0) AS total_volume_paid,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (
            WHERE ${paidRegistration(
              'r'
            )} AND COALESCE(r.paid_at, r.created_at) >= $3 AND COALESCE(r.paid_at, r.created_at) < $1
          ), 0) AS previous_volume_paid,
          COUNT(*) FILTER (
            WHERE ${soldTicket(
              'r'
            )} AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          ) AS tickets_sold,
          COUNT(*) FILTER (
            WHERE ${soldTicket(
              'r'
            )} AND COALESCE(r.paid_at, r.created_at) >= $3 AND COALESCE(r.paid_at, r.created_at) < $1
          ) AS previous_tickets_sold,
          COUNT(*) FILTER (
            WHERE r.payment_status = 'pending' AND ${buyerTotal(
              'r'
            )} > 0 AND r.created_at >= $1 AND r.created_at < $2
          ) AS tickets_pending,
          COUNT(*) FILTER (
            WHERE r.payment_status = 'pending' AND ${buyerTotal(
              'r'
            )} > 0 AND r.created_at >= $3 AND r.created_at < $1
          ) AS previous_tickets_pending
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
        GROUP BY 1
        ORDER BY 1
      `,
    params
  );
module.exports = { queryFinanceResult };
