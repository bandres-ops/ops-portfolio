const db = require('../../config/database');
const queryAlertsResult = ({ organizationWhere, params }) =>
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
  );
module.exports = { queryAlertsResult };
