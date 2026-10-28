const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { recordAuditLog, getRequestIp, getRequestUserAgent } = require('../services/auditLogger');

const { SUPPORTED_BILLING_CURRENCIES } = require('../services/billing/currencies');
const { getSaasMrrBreakdown } = require('../services/billing/saasMrrService');
const BILLING_CURRENCIES = new Set(SUPPORTED_BILLING_CURRENCIES);

const getInvoicesRequiringCurrency = async (_req, res, next) => {
  try {
    const result = await db.query(`
      SELECT i.id, i.organization_id, o.name AS organization_name, i.amount, i.status, i.created_at
      FROM invoices i
      JOIN organizations o ON o.id = i.organization_id
      WHERE i.currency IS NULL AND i.status IN ('draft', 'pending', 'overdue', 'failed')
      ORDER BY i.created_at ASC
    `);
    res.json({ data: result.rows });
  } catch (error) {
    next(error);
  }
};

const assignHistoricalInvoiceCurrency = async (req, res, next) => {
  try {
    const currency = String(req.body?.currency || '').trim().toUpperCase();
    if (!BILLING_CURRENCIES.has(currency)) {
      throw new AppError('Moneda no soportada para billing SaaS', 400, 'INVOICE_CURRENCY_UNSUPPORTED');
    }
    const actor = req.user;
    const invoice = await db.withGlobalTransaction({ actor, reason: 'assign-historical-saas-invoice-currency' }, async (client) => {
      const locked = await client.query('SELECT id, organization_id, amount, status, currency FROM invoices WHERE id = $1 FOR UPDATE', [req.params.invoiceId]);
      if (!locked.rows.length) throw new AppError('Factura no encontrada', 404, 'INVOICE_NOT_FOUND');
      const current = locked.rows[0];
      if (current.currency) throw new AppError('La moneda de la factura ya está registrada', 409, 'INVOICE_CURRENCY_ALREADY_SET');
      if (!['draft', 'pending', 'overdue', 'failed'].includes(current.status)) {
        throw new AppError('El estado de la factura no permite corregir su moneda', 409, 'INVOICE_CURRENCY_IMMUTABLE');
      }
      const updated = await client.query(
        `UPDATE invoices SET currency = $2, updated_at = NOW()
         WHERE id = $1 AND currency IS NULL AND status IN ('draft', 'pending', 'overdue', 'failed')
         RETURNING id, organization_id, amount, currency, status`,
        [current.id, currency]
      );
      if (!updated.rows.length) throw new AppError('La factura cambió durante la operación', 409, 'INVOICE_CURRENCY_CONFLICT');
      await recordAuditLog({
        client,
        userId: actor.id,
        role: actor.role,
        action: 'invoice_currency_assigned',
        entity: 'saas_invoice',
        entityId: current.id,
        organizationId: current.organization_id,
        ip: getRequestIp(req),
        userAgent: getRequestUserAgent(req),
        details: { currency },
      });
      return updated.rows[0];
    });
    res.json({ data: invoice });
  } catch (error) {
    next(error);
  }
};

const CUSTOMER_PLAN_CODES = Object.freeze(['standard', 'pro', 'enterprise']);

/**
 * Obtener todos los planes del SaaS
 */
const getPlans = async (req, res, next) => {
  try {
    // Legacy plans remain queryable by internal tooling, but are not offered to new customers.
    const result = await db.query(`
      SELECT * FROM plans
      WHERE COALESCE(is_legacy, FALSE) = FALSE
        AND plan_code IN ('standard', 'pro', 'enterprise')
      ORDER BY COALESCE(monthly_price, 0) ASC, price ASC
    `);
    res.json({ data: result.rows });
  } catch (error) {
    next(error);
  }
};

/**
 * Crear un nuevo plan SaaS
 */
const createPlan = async (req, res, next) => {
  try {
    const { name, limits, price } = req.body;
    
    if (!name || !limits || price === undefined) {
      throw new AppError('Datos incompletos para crear el plan', 400);
    }
    const normalizedName = String(name).trim().toLowerCase();
    if (!CUSTOMER_PLAN_CODES.includes(normalizedName)) {
      throw new AppError('Solo pueden crearse los planes Standard, Pro o Enterprise. Starter y Business son legacy.', 400, 'PLAN_NOT_AVAILABLE_FOR_NEW_CUSTOMERS');
    }

    const result = await db.query(
      'INSERT INTO plans (name, limits, price) VALUES ($1, $2, $3) RETURNING *',
      [name, limits, price]
    );

    res.status(201).json({ data: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') { // unique violation
      next(new AppError('Ya existe un plan con ese nombre', 400));
    } else {
      next(error);
    }
  }
};

/**
 * Asignar manualmente un plan a una organización (override)
 */
const assignPlanToOrg = async (req, res, next) => {
  try {
    const { organizationId } = req.params;
    const { planId } = req.body;

    if (!planId) {
      throw new AppError('El plan_id es requerido', 400);
    }

    const result = await db.query(
      'UPDATE organizations SET active_plan_id = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [planId, organizationId]
    );

    if (result.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    res.json({ data: result.rows[0] });
  } catch (error) {
    next(error);
  }
};

/**
 * Métricas financieras del SaaS (MRR, Suscripciones activas)
 */
const getSaaSBillingMetrics = async (req, res, next) => {
  try {
    const [result, saasMrr] = await Promise.all([db.query(`
      WITH cutoff AS (
        SELECT NOW() - interval '1 month' AS previous_at
      ), current_metrics AS (
        SELECT
          COUNT(*) FILTER (WHERE s.status = 'active' AND s.current_period_end > NOW()) AS active_subscriptions
        FROM subscriptions s
        JOIN plans p ON p.id = s.plan_id
        JOIN organizations o ON o.id = s.organization_id
        WHERE o.name != 'Default Organization' AND o.deleted_at IS NULL
      ), previous_metrics AS (
        SELECT
          COUNT(*) AS active_subscriptions
        FROM subscriptions s
        JOIN plans p ON p.id = s.plan_id
        JOIN organizations o ON o.id = s.organization_id
        CROSS JOIN cutoff c
        WHERE o.name != 'Default Organization'
          AND o.created_at <= c.previous_at
          AND s.created_at <= c.previous_at
          AND s.current_period_start <= c.previous_at
          AND s.current_period_end >= c.previous_at
      )
      SELECT
        cm.active_subscriptions,
        pm.active_subscriptions AS previous_active_subscriptions,
        (SELECT COUNT(*) FROM organizations o WHERE o.name != 'Default Organization' AND o.deleted_at IS NULL) AS organizations,
        (SELECT COUNT(*) FROM organizations o CROSS JOIN cutoff c WHERE o.name != 'Default Organization' AND o.created_at <= c.previous_at) AS previous_organizations,
        (SELECT COUNT(*) FROM incidents WHERE status IN ('OPEN', 'IN_PROGRESS')) AS open_incidents,
        (SELECT COUNT(*) FROM incidents i CROSS JOIN cutoff c WHERE i.occurred_at <= c.previous_at AND (i.resolved_at IS NULL OR i.resolved_at > c.previous_at) AND (i.cancelled_at IS NULL OR i.cancelled_at > c.previous_at)) AS previous_open_incidents,
        (SELECT COUNT(*) FROM invoices i JOIN organizations o ON o.id = i.organization_id WHERE i.status = 'overdue' AND o.name != 'Default Organization') AS overdue_payments,
        NULL::numeric AS total_revenue
      FROM current_metrics cm CROSS JOIN previous_metrics pm
    `), getSaasMrrBreakdown()]);

    const row = result.rows[0] || {};

    res.json({
      data: {
        mrr: saasMrr.current,
        mrr_currency: saasMrr.currency,
        mrr_by_currency: saasMrr.currentByCurrency,
        mrr_verified_subscriptions: saasMrr.verifiedSubscriptions,
        mrr_unverified_subscriptions: saasMrr.unverifiedSubscriptions,
        mrr_active_subscriptions: saasMrr.activeSubscriptions,
        mrr_expired_subscriptions: saasMrr.expiredSubscriptions,
        active_subscriptions: Number(row.active_subscriptions || 0),
        organizations: Number(row.organizations || 0),
        open_incidents: Number(row.open_incidents || 0),
        overdue_payments: Number(row.overdue_payments || 0),
        // Historical invoices may still lack currency. Keep the field empty
        // until revenue can be grouped by a verified invoice currency.
        total_revenue: null,
        total_revenue_currency_unavailable: true,
        previous: {
          mrr: null,
          active_subscriptions: Number(row.previous_active_subscriptions || 0),
          organizations: Number(row.previous_organizations || 0),
          open_incidents: Number(row.previous_open_incidents || 0),
        },
        comparison_period: 'Últimos 30 días frente a los 30 días anteriores',
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPlans,
  createPlan,
  assignPlanToOrg,
  getSaaSBillingMetrics,
  getInvoicesRequiringCurrency,
  assignHistoricalInvoiceCurrency
};
