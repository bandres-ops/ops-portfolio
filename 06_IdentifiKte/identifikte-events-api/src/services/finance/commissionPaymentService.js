const crypto = require('node:crypto');
const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const repository = require('../../repositories/commissionPaymentRepository');
const { toMinor } = require('./commissionMoney');
const { balances } = require('./commissionAccountService');

const assertActor = (actor) => {
  if (actor?.role !== 'superadmin' || !actor.id) throw new AppError('Solo superadmin puede conciliar comisiones.', 403, 'FORBIDDEN');
};
const inAccount = (organizationId, actor, callback) => {
  assertActor(actor);
  return db.withGlobalTransaction({ actor, reason: 'manage-organization-commission-payment' }, async (client) => {
    await repository.assertOrganization(client, organizationId);
    await repository.lockAccount(client, organizationId);
    return callback(client);
  });
};
const report = ({ organizationId, actor, input }) => inAccount(organizationId, actor, async (client) => {
  const minor = toMinor(input.amount, input.currency);
  const paidAt = new Date(input.paidAt);
  if (!Number.isFinite(paidAt.getTime()) || paidAt.getTime() > Date.now()) {
    throw new AppError('La fecha del pago no puede ser futura ni inválida.', 400, 'COMMISSION_DATE_INVALID');
  }
  const values = [organizationId, input.currency, minor.toString(), input.method, input.reference.trim(),
    paidAt.toISOString(), input.note || '', actor.id];
  const fingerprint = crypto.createHash('sha256').update(JSON.stringify(values)).digest('hex');
  const prior = await client.query('SELECT * FROM organization_commission_payments WHERE organization_id=$1 AND idempotency_key=$2', [organizationId, input.idempotencyKey]);
  if (prior.rows[0]) {
    if (prior.rows[0].request_fingerprint !== fingerprint) throw new AppError('Este intento corresponde a otro pago.', 409, 'COMMISSION_IDEMPOTENCY_CONFLICT');
    return repository.serialize(prior.rows[0]);
  }
  const duplicate = await client.query(`SELECT id FROM organization_commission_payments WHERE organization_id=$1 AND currency=$2
    AND method=$3 AND lower(trim(reference))=lower(trim($4)) AND status IN ('reported','confirmed')`, values.slice(0, 2).concat(input.method, input.reference));
  if (duplicate.rows[0]) throw new AppError('Esa referencia ya está registrada. Revisá el pago existente.', 409, 'COMMISSION_REFERENCE_DUPLICATE');
  const { rows } = await client.query(`INSERT INTO organization_commission_payments
    (organization_id,currency,amount_minor,method,reference,paid_at,note,created_by,idempotency_key,request_fingerprint)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`, [...values, input.idempotencyKey, fingerprint]);
  await repository.history(client, organizationId, rows[0].id, actor, 'reported', { amountMinor: minor.toString(), currency: input.currency, method: input.method });
  return repository.serialize(rows[0]);
});

const assertTransition = (payment, action) => {
  if (!['confirmed', 'rejected', 'reversed'].includes(action)) throw new AppError('Acción no válida.', 400, 'COMMISSION_ACTION_INVALID');
  if (payment.status === action) return false;
  const permitted = action === 'reversed' ? payment.status === 'confirmed' : payment.status === 'reported';
  if (!permitted) throw new AppError('El estado de este pago ya cambió. Actualizá la lista.', 409, 'COMMISSION_STATE_CONFLICT');
  return true;
};
const assertConfirmation = async (client, organizationId, payment, allowCredit) => {
  if (!payment.receipt_file_id) throw new AppError('Adjuntá el comprobante antes de confirmar.', 409, 'COMMISSION_RECEIPT_REQUIRED');
  const accounts = await balances(client, organizationId);
  const due = accounts.find((row) => row.currency === payment.currency)?.dueMinor || '0';
  if (BigInt(payment.amount_minor) > BigInt(due) && !allowCredit) {
    throw new AppError('El pago supera el saldo registrado. Confirmá expresamente el saldo a favor o revisá el importe.',
      409, 'COMMISSION_CREDIT_CONFIRMATION_REQUIRED');
  }
};
const transition = ({ organizationId, id, actor, action, reason, allowCredit = false }) => inAccount(organizationId, actor, async (client) => {
  const payment = await repository.paymentById(client, organizationId, id);
  if (!assertTransition(payment, action)) return repository.serialize(payment);
  if (action === 'confirmed') await assertConfirmation(client, organizationId, payment, allowCredit);
  if (action !== 'confirmed' && !String(reason || '').trim()) throw new AppError('Ingresá el motivo.', 400, 'COMMISSION_REASON_REQUIRED');
  const { rows } = await client.query(`UPDATE organization_commission_payments SET status=$3::varchar,decision_reason=$4,
    confirmed_at=CASE WHEN $3::varchar='confirmed' THEN NOW() ELSE confirmed_at END,
    confirmed_by=CASE WHEN $3::varchar='confirmed' THEN $5 ELSE confirmed_by END,updated_at=NOW()
    WHERE id=$1 AND organization_id=$2 RETURNING *`, [id, organizationId, action, reason || null, actor.id]);
  await repository.history(client, organizationId, id, actor, action, { previousStatus: payment.status, reason: reason || null, allowCredit });
  return repository.serialize(rows[0]);
});
module.exports = { report, transition, inAccount, assertTransition };
