const { AppError } = require('../middleware/errorHandler');
const { recordAuditLog } = require('../services/auditLogger');

const assertOrganization = async (client, organizationId) => {
  const result = await client.query("SELECT id,name FROM organizations WHERE id=$1 AND deleted_at IS NULL AND name<>'Default Organization'", [organizationId]);
  if (!result.rows[0]) throw new AppError('Organización no encontrada.', 404, 'COMMISSION_ORGANIZATION_NOT_FOUND');
  return result.rows[0];
};
const lockAccount = (client, organizationId) => client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`commission-account:${organizationId}`]);
const paymentById = async (client, organizationId, id) => {
  const { rows } = await client.query('SELECT * FROM organization_commission_payments WHERE id=$1 AND organization_id=$2 FOR UPDATE', [id, organizationId]);
  if (!rows[0]) throw new AppError('Pago de comisión no encontrado.', 404, 'COMMISSION_PAYMENT_NOT_FOUND');
  return rows[0];
};
const totals = async (client, organizationId = null) => (await client.query(`SELECT organization_id,currency,
  COALESCE(SUM(amount_minor) FILTER(WHERE status='confirmed'),0)::text AS confirmed_minor,
  COALESCE(SUM(amount_minor) FILTER(WHERE status='reported'),0)::text AS reported_minor
  FROM organization_commission_payments WHERE ($1::uuid IS NULL OR organization_id=$1)
  GROUP BY organization_id,currency`, [organizationId])).rows;

const history = async (client, organizationId, paymentId, actor, action, metadata = {}) => {
  const details = { ...metadata, actorName: actor.fullName || actor.full_name || actor.email || actor.id };
  await client.query(`INSERT INTO organization_commission_payment_history(organization_id,payment_id,actor_id,action,metadata)
    VALUES($1,$2,$3,$4,$5::jsonb)`, [organizationId, paymentId, actor.id, action, JSON.stringify(details)]);
  await recordAuditLog({ client, organizationId, userId: actor.id, role: actor.role,
    action: `commission_payment.${action}`, entity: 'organization_commission_payment', entityId: paymentId, details });
};
const serialize = (row) => {
  const payment = { ...row };
  delete payment.idempotency_key;
  delete payment.request_fingerprint;
  delete payment.receipt_file_id;
  return { ...payment, amount_minor: String(row.amount_minor), amount: Number(row.amount_minor) / 100, hasReceipt: Boolean(row.receipt_file_id) };
};
module.exports = { assertOrganization, lockAccount, paymentById, totals, history, serialize };
