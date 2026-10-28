const db = require('../../config/database');
const { SUPPORTED_BILLING_CURRENCIES } = require('./currencies');

const supportedCurrencies = new Set(SUPPORTED_BILLING_CURRENCIES);

// A plan price has no currency and may have changed since a subscription was
// created. Only a paid recurring invoice can establish an observed amount and
// currency; one-off upgrades and unlinked legacy invoices are excluded.
const getSaasMrrBreakdown = async ({ organizationId, search } = {}) => {
  const conditions = ["o.deleted_at IS NULL", "o.name <> 'Default Organization'", "s.status = 'active'", "p.billing_mode <> 'transactional'"];
  const params = [];
  if (organizationId) {
    params.push(organizationId);
    conditions.push(`o.id = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`o.name ILIKE $${params.length}`);
  }

  const result = await db.query(`
    SELECT s.id AS subscription_id, s.current_period_end > NOW() AS period_is_current,
           p.id AS plan_id, p.interval_count, p.interval_type,
           renewal.amount, renewal.currency
    FROM subscriptions s
    JOIN organizations o ON o.id = s.organization_id
    JOIN plans p ON p.id = s.plan_id
    LEFT JOIN LATERAL (
      SELECT i.amount, i.currency
      FROM invoices i
      WHERE i.subscription_id = s.id
        AND i.organization_id = s.organization_id
        AND i.status = 'paid'
        AND i.paid_at IS NOT NULL
        AND i.description = 'Renovación de Suscripción'
        AND i.paid_at > COALESCE((
          SELECT MAX(h.created_at) FROM subscription_history h
          WHERE h.subscription_id = s.id AND h.change_type IN ('upgrade', 'downgrade')
        ), '-infinity'::timestamp)
      ORDER BY i.paid_at DESC, i.id DESC
      LIMIT 1
    ) renewal ON TRUE
    WHERE ${conditions.join(' AND ')}
  `, params);

  const totals = new Map();
  const planTotals = new Map();
  let unverifiedSubscriptions = 0;
  let verifiedSubscriptions = 0;
  let activeSubscriptions = 0;
  let expiredSubscriptions = 0;
  for (const row of result.rows) {
    const plan = planTotals.get(row.plan_id) || { planId: row.plan_id, activeSubscriptions: 0, expiredSubscriptions: 0, verifiedSubscriptions: 0, unverifiedSubscriptions: 0, byCurrency: new Map() };
    if (!row.period_is_current) {
      expiredSubscriptions += 1;
      plan.expiredSubscriptions += 1;
      planTotals.set(row.plan_id, plan);
      continue;
    }
    activeSubscriptions += 1;
    plan.activeSubscriptions += 1;
    const intervalCount = Number(row.interval_count);
    const intervalType = String(row.interval_type || '').toLowerCase();
    const months = intervalType.startsWith('month') ? intervalCount : intervalType.startsWith('year') ? intervalCount * 12 : null;
    const currency = String(row.currency || '').trim().toUpperCase();
    const amount = row.amount === null || row.amount === undefined ? NaN : Number(row.amount);
    if (!months || !Number.isFinite(months) || !Number.isFinite(amount) || amount < 0 || !supportedCurrencies.has(currency)) {
      unverifiedSubscriptions += 1;
      plan.unverifiedSubscriptions += 1;
    } else {
      const monthlyAmount = amount / months;
      totals.set(currency, (totals.get(currency) || 0) + monthlyAmount);
      plan.byCurrency.set(currency, (plan.byCurrency.get(currency) || 0) + monthlyAmount);
      verifiedSubscriptions += 1;
      plan.verifiedSubscriptions += 1;
    }
    planTotals.set(row.plan_id, plan);
  }

  const byCurrency = (map) => [...map].sort(([left], [right]) => left.localeCompare(right)).map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }));
  const currentByCurrency = byCurrency(totals);
  return {
    current: currentByCurrency.length === 1 ? currentByCurrency[0].amount : null,
    previous: null, // Historical contract terms are not stored; avoid a fabricated comparison.
    currency: currentByCurrency.length === 1 ? currentByCurrency[0].currency : null,
    mixedCurrencies: currentByCurrency.length > 1,
    currentByCurrency,
    activeSubscriptions,
    expiredSubscriptions,
    verifiedSubscriptions,
    unverifiedSubscriptions,
    source: 'Importes mensuales calculados con la última factura de renovación pagada y su moneda; los contratos sin comprobante quedan fuera.',
    byPlan: [...planTotals.values()].map((plan) => ({
      planId: plan.planId,
      activeSubscriptions: plan.activeSubscriptions,
      expiredSubscriptions: plan.expiredSubscriptions,
      verifiedSubscriptions: plan.verifiedSubscriptions,
      unverifiedSubscriptions: plan.unverifiedSubscriptions,
      currentByCurrency: byCurrency(plan.byCurrency),
    })),
  };
};

module.exports = { getSaasMrrBreakdown };
