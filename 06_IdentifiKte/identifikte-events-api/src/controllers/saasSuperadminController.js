const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

/**
 * Obtener todos los planes del SaaS
 */
const getPlans = async (req, res, next) => {
  try {
    const result = await db.query('SELECT * FROM plans ORDER BY COALESCE(monthly_price, 0) ASC, price ASC');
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
    // Calcular MRR sumando el precio de los planes de las suscripciones activas
    const mrrResult = await db.query(`
      SELECT COALESCE(SUM(p.price), 0) as mrr
      FROM subscriptions s
      JOIN plans p ON s.plan_id = p.id
      JOIN organizations o ON s.organization_id = o.id
      WHERE s.status = 'active' AND o.name != 'Default Organization'
    `);

    // Contar suscripciones activas
    const subsResult = await db.query(`
      SELECT COUNT(*) as total_active
      FROM subscriptions s
      JOIN organizations o ON s.organization_id = o.id
      WHERE s.status = 'active' AND o.name != 'Default Organization'
    `);

    // Facturación total histórica
    const revenueResult = await db.query(`
      SELECT COALESCE(SUM(amount), 0) as total_revenue
      FROM invoices i
      JOIN organizations o ON i.organization_id = o.id
      WHERE i.status = 'paid' AND o.name != 'Default Organization'
    `);

    res.json({
      data: {
        mrr: parseFloat(mrrResult.rows[0].mrr),
        active_subscriptions: parseInt(subsResult.rows[0].total_active, 10),
        total_revenue: parseFloat(revenueResult.rows[0].total_revenue)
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
  getSaaSBillingMetrics
};
