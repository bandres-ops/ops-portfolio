const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const {
  normalizeRegistrationFormSchema,
} = require('../services/registrationFormSchema');
const { hasFeatureFromLimits } = require('../services/billing/featureEntitlementService');

const getEventRegistrationFormSchema = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `SELECT e.id, e.slug, e.name, e.settings, e.registration_form_schema, e.registration_mode,
              o.name as organization_name, o.branding as organization_branding
       FROM events e
       LEFT JOIN organizations o ON e.organization_id = o.id
       WHERE e.id = $1
       LIMIT 1`,
      [eventId]
    );

    if (result.rows.length === 0) {
      throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    }

    const row = result.rows[0];

    res.json({
      success: true,
      data: {
        slug: row.slug,
        name: row.name,
        coverUrl: row.settings?.coverUrl || '',
        registrationFormSchema: normalizeRegistrationFormSchema(row.registration_form_schema),
        registrationMode: row.registration_mode || 'custom',
        organizationName: row.organization_name,
        organizationBranding: row.organization_branding || {},
      },
    });
  } catch (err) {
    next(err);
  }
};

const updateEventRegistrationFormSchema = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { registrationFormSchema } = req.body;

    const normalizedSchema = normalizeRegistrationFormSchema(registrationFormSchema);

    // Fetch current event to check organization plan limits and registration mode
    const eventQuery = await db.query(
      `SELECT e.registration_form_schema, e.registration_mode,
              COALESCE(event_plan.limits, sub_plan.limits, base_plan.limits)
                || COALESCE(o.plan_overrides, '{}'::jsonb) AS limits
       FROM events e
       JOIN organizations o ON e.organization_id = o.id
       JOIN plans base_plan ON o.active_plan_id = base_plan.id
       LEFT JOIN subscriptions sub ON sub.organization_id = o.id AND sub.status = 'active'
       LEFT JOIN plans sub_plan ON sub.plan_id = sub_plan.id
       LEFT JOIN event_entitlements entitlement ON entitlement.event_id = e.id
         AND entitlement.organization_id = e.organization_id
         AND entitlement.status = 'active'
       LEFT JOIN plans event_plan ON entitlement.plan_code = event_plan.plan_code
       WHERE e.id = $1`,
      [eventId]
    );

    if (eventQuery.rows.length === 0) {
      throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    }

    const regMode = eventQuery.rows[0].registration_mode || 'custom';
    if (regMode !== 'custom') {
      throw new AppError(
        `No se puede editar el formulario en modo "${regMode}". Cambiá el modo del evento a "Formulario personalizado" para editarlo.`,
        400,
        'INVALID_REGISTRATION_MODE'
      );
    }

    const limits = eventQuery.rows[0].limits || {};
    const hasFileField = normalizedSchema.some(field => field.type === 'file');
    const hasAdvancedFormFeatures = normalizedSchema.sections?.length > 1
      || normalizedSchema.fields.some(field => field.logic || field.richText);

    if (!hasFeatureFromLimits(limits, 'ADVANCED_FORMS') && hasAdvancedFormFeatures) {
      throw new AppError('Los formularios avanzados no están incluidos en tu plan actual.', 403, 'PLAN_FEATURE_UNAVAILABLE');
    }
    if (!hasFeatureFromLimits(limits, 'FILE_UPLOADS') && hasFileField) {
      throw new AppError('Tu plan actual no permite campos de subida de archivos. Actualiza tu plan para usar esta función.', 403, 'PLAN_LIMIT_EXCEEDED');
    }

    const result = await db.query(
      `UPDATE events
       SET registration_form_schema = $1::jsonb,
           updated_at = NOW()
       WHERE id = $2
       RETURNING id, registration_form_schema`,
      [JSON.stringify(normalizedSchema), eventId]
    );

    if (result.rows.length === 0) {
      throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    }

    res.json({
      success: true,
      data: {
        registrationFormSchema: normalizeRegistrationFormSchema(result.rows[0].registration_form_schema),
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getEventRegistrationFormSchema,
  updateEventRegistrationFormSchema,
};
