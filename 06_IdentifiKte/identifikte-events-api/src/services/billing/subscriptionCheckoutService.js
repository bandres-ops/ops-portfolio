const db = require('../../config/database');
const { AppError } = require('../../middleware/errorHandler');
const repository = require('../../repositories/subscriptionCheckoutRepository');
const preparation = require('./subscriptionCheckoutPreparation');
const { generateInvoice, processPayment, getOrganizationPayerEmail } = require('./billingService');

const reserveChange = async (client, organizationId, current, plan) => {
  const pending = await preparation.pendingChange(client, organizationId, current, plan);
  if (pending) return pending;
  await repository.recordChange(client, organizationId, current, plan);
  const invoice = await generateInvoice({ organizationId, subscriptionId: current.id, amount: Number(plan.price),
    currency: 'ARS', description: `Cambio a Plan ${plan.name}`, periodStart: current.current_period_start,
    periodEnd: current.current_period_end, client });
  const change = { ...repository.termsFor(plan), previous_plan_id: current.plan_id, target_plan_id: plan.id };
  await client.query('UPDATE invoices SET plan_change=$1::jsonb WHERE id=$2 AND organization_id=$3',
    [JSON.stringify(change), invoice.id, organizationId]);
  return invoice;
};

const checkoutInvoice = async (organizationId, invoice) => {
  const checkout = await processPayment({ organizationId, invoiceId: invoice.id, provider: 'mercadopago' });
  return { success: true, proratedAmount: Number(invoice.amount), invoice, checkoutUrl: checkout.checkoutUrl || null };
};

const checkoutSubscription = async (client, organizationId, subscription, plan, adapter) => {
  const checkout = await adapter.createSubscriptionCheckout(
    { id: subscription.id, payer_email: await getOrganizationPayerEmail(organizationId, client) }, plan);
  await db.query(`UPDATE subscriptions SET provider_subscription_id=$1,provider_checkout_url=$2,updated_at=NOW() WHERE id=$3`,
    [checkout.providerSubscriptionId || null, checkout.checkoutUrl || null, subscription.id]);
  return { success: true, proratedAmount: Number(plan.price), invoice: null, checkoutUrl: checkout.checkoutUrl || null };
};

const changePlan = async (organizationId, planId, adapter) => {
  const client = await db.pool.connect();
  let committed = false;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`subscription-checkout:${organizationId}`]);
    const context = await repository.loadContext(client, organizationId, planId);
    const { plan } = context;
    const renewal = await preparation.resolveRenewal(client, context.current, plan, adapter);
    const current = renewal.current;
    const pending = renewal.response || (!current && Number(plan.price) > 0
      ? await preparation.pendingSubscription(client, organizationId, plan) : null);
    if (pending) {
      await client.query('COMMIT'); committed = true;
      return pending;
    }
    if (current?.plan_id === plan.id) throw new AppError('La organización ya se encuentra en este plan', 400);
    if (current && Number(plan.price) > 0) {
      if (current.cancel_at_period_end) throw new AppError('El acuerdo anterior está cancelado. Verificá la renovación antes de cambiar el plan.',
        409, 'SUBSCRIPTION_PLAN_CHANGE_CONFLICT');
      const invoice = await reserveChange(client, organizationId, current, plan);
      await client.query('COMMIT'); committed = true;
      return await checkoutInvoice(organizationId, invoice);
    }
    const subscription = current || await repository.reserveSubscription(client, organizationId, plan);
    if (Number(plan.price) === 0) {
      if (current) await repository.recordChange(client, organizationId, current, plan);
      await preparation.applyFreePlan(client, organizationId, current, plan, adapter);
    }
    await client.query('COMMIT'); committed = true;
    if (Number(plan.price) > 0) return await checkoutSubscription(client, organizationId, subscription, plan, adapter);
    return { success: true, proratedAmount: 0, invoice: null, checkoutUrl: null };
  } catch (error) {
    if (!committed) await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
};

module.exports = { changePlan };
