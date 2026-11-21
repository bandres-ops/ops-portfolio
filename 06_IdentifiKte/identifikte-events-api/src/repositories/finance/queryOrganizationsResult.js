const db = require('../../config/database');
const { buyerTotal } = require('../../services/metricsDefinitions');
const { paidRegistration } = require('../../services/metricsDefinitions');
const { registrationSource } = require('../../services/metricsDefinitions');
const queryOrganizationsResult = ({ confirmedMarketplaceFee, organizationWhere, params, query }) =>
  db.query(
    `
        WITH performance AS (
          SELECT
            o.id AS org_id, o.name AS org_name, COALESCE(o.status, 'active') AS org_status,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 0) AS fee_percent,
            COUNT(DISTINCT e.id) AS event_count,
            COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
            COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS total_volume,
            SUM(provider_fee.marketplace_fee_confirmed - COALESCE(provider_fee.marketplace_fee_reversed,0)) FILTER (
              WHERE ${paidRegistration('r')} AND ${registrationSource(
      'r',
      'e'
    )} = 'provider' AND ${confirmedMarketplaceFee()}
            ) AS platform_revenue,
            COUNT(*) FILTER (WHERE ${paidRegistration('r')} AND ${registrationSource(
      'r',
      'e'
    )} = 'provider' AND NOT COALESCE(${confirmedMarketplaceFee()}, FALSE)) AS platform_revenue_unknown_count,
            GREATEST(
              o.updated_at,
              COALESCE(MAX(e.updated_at), o.updated_at),
              COALESCE(MAX(r.updated_at), o.updated_at),
              COALESCE((SELECT MAX(a.timestamp) FROM audit_logs a WHERE a.organization_id = o.id), o.updated_at),
              COALESCE((SELECT MAX(el.created_at) FROM email_logs el WHERE el.organization_id = o.id), o.updated_at),
              COALESCE((SELECT MAX(pay.created_at) FROM payments pay WHERE pay.organization_id = o.id), o.updated_at)
            ) AS last_activity,
            CASE
              WHEN EXISTS (SELECT 1 FROM invoices i WHERE i.organization_id = o.id AND i.status <> 'paid' AND COALESCE(i.billing_period_end, i.created_at + interval '30 days') < NOW()) THEN 'overdue'
              WHEN EXISTS (SELECT 1 FROM payments pay WHERE pay.organization_id = o.id AND pay.status = 'failed' AND pay.created_at >= $1) THEN 'failed'
              WHEN EXISTS (SELECT 1 FROM invoices i WHERE i.organization_id = o.id AND i.status <> 'paid') THEN 'pending'
              ELSE 'current'
            END AS billing_status
          FROM organizations o
          LEFT JOIN plans p ON p.id = o.active_plan_id
          LEFT JOIN events e ON e.organization_id = o.id
          LEFT JOIN registrations r ON r.event_id = e.id
            AND COALESCE(r.paid_at, r.created_at) >= $1 AND COALESCE(r.paid_at, r.created_at) < $2
          LEFT JOIN LATERAL (
            SELECT s.provider_status, s.marketplace_fee_confirmed, s.marketplace_fee_reversed, s.marketplace_fee_status, s.discrepancies
            FROM payment_provider_snapshots s WHERE s.registration_id=r.id AND s.organization_id=o.id
            ORDER BY s.checked_at DESC LIMIT 1
          ) provider_fee ON TRUE
          WHERE ${organizationWhere}
          GROUP BY o.id, o.name, o.status, o.updated_at, p.name, p.limits, 7
        )
        SELECT * FROM performance
        ${query.billingStatus ? `WHERE billing_status = $${params.length + 1}` : ''}
        ORDER BY total_volume DESC, org_name ASC
      `,
    query.billingStatus ? [...params, query.billingStatus] : params
  );
module.exports = { queryOrganizationsResult };
