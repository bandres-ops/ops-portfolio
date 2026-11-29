const db = require('../../config/database');
const { balances } = require('./commissionAccountService');

const loadManualCommissionReport = async ({ organizationId = null, search = null, periodStart, previousStart, periodEnd }) => {
  const client = db;
  const accounts = await balances(client, organizationId);
  const result = await client.query(`SELECT p.currency,p.organization_id,
    COALESCE(SUM(p.amount_minor) FILTER(WHERE p.paid_at>=$3 AND p.paid_at<$4),0)::text AS current_minor,
    COALESCE(SUM(p.amount_minor) FILTER(WHERE p.paid_at>=$5 AND p.paid_at<$3),0)::text AS previous_minor
    FROM organization_commission_payments p JOIN organizations o ON o.id=p.organization_id
    WHERE p.status='confirmed' AND p.paid_at>=$5 AND p.paid_at<$4 AND o.deleted_at IS NULL AND o.name<>'Default Organization'
      AND ($1::uuid IS NULL OR p.organization_id=$1) AND ($2::text IS NULL OR o.name ILIKE '%'||$2||'%')
    GROUP BY p.currency,p.organization_id`, [organizationId, search, periodStart, periodEnd, previousStart]);
  // Apply organization-name filters to balances too, without relying on a paginated UI list.
  const organizations = await client.query(`SELECT id,name FROM organizations WHERE deleted_at IS NULL
    AND name<>'Default Organization' AND ($1::uuid IS NULL OR id=$1) AND ($2::text IS NULL OR name ILIKE '%'||$2||'%')`, [organizationId, search]);
  const visible = new Set(organizations.rows.map((row) => row.id));
  const names = new Map(organizations.rows.map((row) => [row.id, row.name]));
  return { accounts: accounts.filter((row) => visible.has(row.organizationId)).map((row) => ({ ...row, organizationName: names.get(row.organizationId) })), rows: result.rows, periodStart };
};

module.exports = { loadManualCommissionReport, ...require('./manualCommissionCalculations') };
