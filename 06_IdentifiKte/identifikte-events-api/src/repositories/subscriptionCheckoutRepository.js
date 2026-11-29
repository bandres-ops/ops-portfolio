const { AppError } = require('../middleware/errorHandler');

const loadContext = async (client, organizationId, planId) => {
  const current = await client.query(`SELECT s.*, p.price as current_price, p.billing_mode AS current_billing_mode,
    (s.status='past_due' OR s.current_period_end <= NOW()) AS period_has_expired
    FROM subscriptions s JOIN plans p ON s.plan_id=p.id
    WHERE s.organization_id=$1 AND s.status IN ('active','past_due')
    ORDER BY s.created_at DESC LIMIT 1 FOR UPDATE OF s`, [organizationId]);
  const plans = await client.query(`SELECT * FROM plans WHERE id=$1
    AND COALESCE(is_legacy,FALSE)=FALSE AND plan_code IN ('standard','pro','enterprise')`, [planId]);
  const plan = plans.rows[0];
  if (!plan) throw new AppError('Plan no encontrado', 404);
  if (plan.billing_mode === 'custom' || plan.plan_code === 'enterprise') {
    throw new AppError('Este plan requiere un contrato aprobado por el equipo comercial.', 409, 'PLAN_CONTRACT_REQUIRED');
  }
  if (plan.price == null || !Number.isFinite(Number(plan.price)) || Number(plan.price) < 0) {
    throw new AppError('El precio contractual del plan no es válido.', 409, 'PLAN_PRICE_INVALID');
  }
  return { current: current.rows[0], plan };
};

const termsFor = (plan) => ({ amount: String(plan.price), currency: 'ARS',
  interval_count: plan.interval_count || 1, interval_type: plan.interval_type || 'months' });

const recordChange = (client, organizationId, current, plan) => client.query(`INSERT INTO subscription_history
  (organization_id,subscription_id,previous_plan_id,new_plan_id,change_type,prorated_amount)
  VALUES($1,$2,$3,$4,$5,$6)`, [organizationId, current.id, current.plan_id, plan.id,
  Number(plan.price) > Number(current.current_price) ? 'upgrade' : 'downgrade', Number(plan.price)]);

const reserveSubscription = async (client, organizationId, plan) => {
  const terms = termsFor(plan);
  const { rows } = await client.query(`INSERT INTO subscriptions
    (organization_id,plan_id,status,current_period_start,current_period_end)
    VALUES($1,$2,$5,NOW(),NOW()+($3||' '||$4)::interval) RETURNING *`,
  [organizationId, plan.id, terms.interval_count, terms.interval_type, Number(plan.price) > 0 ? 'pending_payment' : 'active']);
  const subscription = rows[0];
  await client.query('UPDATE subscriptions SET contract_terms=$1::jsonb WHERE id=$2', [JSON.stringify(terms), subscription.id]);
  await client.query(`INSERT INTO subscription_history
    (organization_id,subscription_id,new_plan_id,change_type,prorated_amount) VALUES($1,$2,$3,'upgrade',$4)`,
  [organizationId, subscription.id, plan.id, Number(plan.price)]);
  return subscription;
};

module.exports = { loadContext, termsFor, recordChange, reserveSubscription };
