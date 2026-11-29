const db = require('../../config/database');
const { getRecordedFees } = require('../../repositories/registrationFeeRepository');
const repository = require('../../repositories/commissionPaymentRepository');
const { buildCommissionAccounts } = require('./commissionAccountCalculations');

const balances = async (client, organizationId = null) => {
  const fees = await getRecordedFees({ organizationId, excludeSystemOrganization: true }, client);
  const payments = await repository.totals(client, organizationId);
  return buildCommissionAccounts(fees, payments);
};
const getAccount = (organizationId, page = 1) => db.withTenantTransaction(organizationId, async (client) => {
  const organization = await repository.assertOrganization(client, organizationId);
  const account = await balances(client, organizationId);
  const result = await client.query(`SELECT * FROM organization_commission_payments WHERE organization_id=$1
    ORDER BY created_at DESC,id DESC LIMIT 26 OFFSET $2`, [organizationId, (page - 1) * 25]);
  return { organization, balances: account, payments: result.rows.slice(0, 25).map(repository.serialize), page, hasMore: result.rows.length > 25 };
});
const getHistory = (organizationId, id) => db.withTenantTransaction(organizationId, async (client) => {
  await repository.paymentById(client, organizationId, id);
  return (await client.query(`SELECT action,actor_id,metadata,occurred_at FROM organization_commission_payment_history
    WHERE organization_id=$1 AND payment_id=$2 ORDER BY occurred_at,id`, [organizationId, id])).rows;
});
module.exports = { balances, getAccount, getHistory };
