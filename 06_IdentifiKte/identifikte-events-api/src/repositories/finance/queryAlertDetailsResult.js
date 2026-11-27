const db = require('../../config/database');
const queryAlertDetailsResult = ({ organizationWhere, params }) =>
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
  );
module.exports = { queryAlertDetailsResult };
