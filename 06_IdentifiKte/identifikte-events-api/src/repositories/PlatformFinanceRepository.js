const db = require('../config/database');
const {
  paidRegistration,
  registrationSource,
  soldTicket,
  buyerTotal,
} = require('../services/metricsDefinitions');

const loadPlatformFinanceRows = async (query, { periodStart, periodEnd, previousStart }) => {
  const params = [periodStart, periodEnd, previousStart];
  const organizationConditions = [
    'o.deleted_at IS NULL',
    "o.name <> 'Default Organization'",
    '$1::timestamp IS NOT NULL',
    '$2::timestamp IS NOT NULL',
    '$3::timestamp IS NOT NULL',
  ];
  if (query.organizationId) {
    params.push(query.organizationId);
    organizationConditions.push(`o.id = $${params.length}`);
  }
  if (query.search) {
    params.push(`%${query.search}%`);
    organizationConditions.push(`o.name ILIKE $${params.length}`);
  }
  const organizationWhere = organizationConditions.join(' AND ');
  const confirmedMarketplaceFee = (alias = 'provider_fee') => `(
      ${alias}.provider_status = 'approved' AND ${alias}.discrepancies = '[]'::jsonb
      AND ${alias}.marketplace_fee_confirmed IS NOT NULL
      AND (${alias}.marketplace_fee_status = 'confirmed'
        OR (${alias}.marketplace_fee_status IN ('partially_reversed','reversed') AND ${alias}.marketplace_fee_reversed IS NOT NULL))
    )`;

  const [
    financeResult,
    countsResult,
    monthlyResult,
    planResult,
    alertsResult,
    organizationsResult,
    alertDetailsResult,
  ] = await Promise.all([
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
    ),
    db.query(
      `
        SELECT
          COUNT(DISTINCT o.id) FILTER (
            WHERE COALESCE(o.status, 'active') = 'active' AND o.created_at < $2
          ) AS active_organizations,
          COUNT(DISTINCT o.id) FILTER (
            WHERE COALESCE(o.status, 'active') = 'active' AND o.created_at < $1
          ) AS previous_active_organizations,
          COUNT(DISTINCT e.id) FILTER (
            WHERE e.status = 'active' AND e.created_at < $2
          ) AS active_events,
          COUNT(DISTINCT e.id) FILTER (
            WHERE e.status = 'active' AND e.created_at < $1
          ) AS previous_active_events,
          COUNT(DISTINCT e.id) AS total_events
        FROM organizations o
        LEFT JOIN events e ON e.organization_id = o.id
        WHERE ${organizationWhere}
      `,
      params
    ),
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
    ),
    db.query(
      `
        SELECT p.id AS plan_id, p.name AS plan_name, p.billing_mode,
          COUNT(DISTINCT o.id) AS organizations
        FROM plans p
        LEFT JOIN organizations o ON o.active_plan_id = p.id
          AND ${organizationWhere}
        GROUP BY p.id, p.name
        ORDER BY CASE p.name WHEN 'Standard' THEN 1 WHEN 'Starter' THEN 1 WHEN 'Pro' THEN 2 WHEN 'Enterprise' THEN 3 ELSE 4 END, p.name
      `,
      params
    ),
    db.query(
      `
        SELECT
          COUNT(DISTINCT i.id) FILTER (WHERE i.status <> 'paid' AND COALESCE(i.billing_period_end, i.created_at + interval '30 days') < NOW()) AS overdue_invoices,
          COUNT(DISTINCT s.id) FILTER (WHERE s.status = 'active' AND s.current_period_end BETWEEN NOW() AND NOW() + interval '30 days') AS upcoming_renewals,
          COUNT(DISTINCT pay.id) FILTER (WHERE pay.metadata->>'checkout_state' = 'reconciliation_required') AS pending_reconciliations,
          COUNT(DISTINCT pay.id) FILTER (WHERE pay.status = 'failed' AND pay.created_at >= $1 AND pay.created_at < $2) AS failed_payments
        FROM organizations o
        LEFT JOIN subscriptions s ON s.organization_id = o.id
        LEFT JOIN invoices i ON i.organization_id = o.id
        LEFT JOIN payments pay ON pay.organization_id = o.id
        WHERE ${organizationWhere}
      `,
      params
    ),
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
    ),
    db.query(
      `
        SELECT * FROM (
          SELECT
            'overdue'::text AS type,
            i.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            i.amount,
            i.currency,
            (i.currency IS NULL) AS currency_unavailable,
            COALESCE(i.billing_period_end, i.created_at + interval '30 days') AS effective_at,
            i.status
          FROM invoices i
          INNER JOIN organizations o ON o.id = i.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          WHERE ${organizationWhere}
            AND i.status <> 'paid'
            AND COALESCE(i.billing_period_end, i.created_at + interval '30 days') < NOW()

          UNION ALL

          SELECT
            'renewal'::text AS type,
            s.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            COALESCE(p.price, 0) AS amount,
            NULL::text AS currency,
            TRUE AS currency_unavailable,
            s.current_period_end AS effective_at,
            s.status
          FROM subscriptions s
          INNER JOIN organizations o ON o.id = s.organization_id
          LEFT JOIN plans p ON p.id = s.plan_id
          WHERE ${organizationWhere}
            AND s.status = 'active'
            AND s.current_period_end BETWEEN NOW() AND NOW() + interval '30 days'

          UNION ALL

          SELECT
            'reconciliation'::text AS type,
            pay.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            pay.amount,
            pay.currency,
            FALSE AS currency_unavailable,
            pay.created_at AS effective_at,
            pay.status
          FROM payments pay
          INNER JOIN organizations o ON o.id = pay.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          WHERE ${organizationWhere}
            AND pay.metadata->>'checkout_state' = 'reconciliation_required'

          UNION ALL

          SELECT
            'failed'::text AS type,
            pay.id,
            o.id AS org_id,
            o.name AS org_name,
            COALESCE(p.name, 'Sin plan') AS plan_name,
            pay.amount,
            pay.currency,
            FALSE AS currency_unavailable,
            pay.created_at AS effective_at,
            pay.status
          FROM payments pay
          INNER JOIN organizations o ON o.id = pay.organization_id
          LEFT JOIN plans p ON p.id = o.active_plan_id
          WHERE ${organizationWhere}
            AND pay.status = 'failed'
            AND pay.created_at >= $1
            AND pay.created_at < $2
        ) AS financial_attention
        ORDER BY effective_at ASC
        LIMIT 100
      `,
      params
    ),
  ]);

  return {
    financeResult,
    countsResult,
    monthlyResult,
    planResult,
    alertsResult,
    organizationsResult,
    alertDetailsResult,
  };
};
module.exports = { loadPlatformFinanceRows };
