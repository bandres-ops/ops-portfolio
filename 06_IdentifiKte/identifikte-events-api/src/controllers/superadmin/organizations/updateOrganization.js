const db = require('../../../config/database');
const { AppError } = require('../../../middleware/errorHandler');
const updateOrganization = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, active_plan_id, currency, plan_overrides } = req.body;

    const org = await db.query('SELECT * FROM organizations WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (org.rows.length === 0) {
      throw new AppError('Organización no encontrada', 404);
    }

    const updates = [];
    const values = [];
    let idx = 1;

    if (name) {
      updates.push(`name = $${idx++}`);
      values.push(name.trim());
    }
    if (active_plan_id !== undefined) {
      updates.push(`active_plan_id = $${idx++}`);
      values.push(active_plan_id || null);
    }
    if (currency) {
      updates.push(`currency = $${idx++}`);
      values.push(currency);
    }
    if (plan_overrides !== undefined) {
      if (!plan_overrides || typeof plan_overrides !== 'object' || Array.isArray(plan_overrides)) {
        throw new AppError('plan_overrides debe ser un objeto JSON', 400, 'VALIDATION_ERROR');
      }
      updates.push(`plan_overrides = $${idx++}::jsonb`);
      values.push(JSON.stringify(plan_overrides));
    }

    if (updates.length === 0) {
      return res.json({ success: true, data: org.rows[0] });
    }

    updates.push(`updated_at = NOW()`);
    values.push(id);

    const result = await db.query(
      `UPDATE organizations SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
      values
    );

    const { calculateDiff } = require('../../../utils/auditUtils');
    const diffConfig = [
      { field: 'name', label: 'Nombre' },
      { field: 'active_plan_id', label: 'Plan Activo' },
      { field: 'currency', label: 'Moneda' },
      { field: 'plan_overrides', label: 'Overrides comerciales' },
    ];

    req.auditDetails = {
      changed_fields: calculateDiff(org.rows[0], result.rows[0], diffConfig),
    };
    req.auditOrganizationId = id;

    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    next(error);
  }
};
module.exports = { updateOrganization };
