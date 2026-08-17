const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const {
  normalizeRegistrationFormSchema,
} = require('../services/registrationFormSchema');

const getEventRegistrationFormSchema = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `SELECT e.id, e.slug, e.name, e.settings, e.registration_form_schema,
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

    res.json({
      success: true,
      data: {
        slug: result.rows[0].slug,
        name: result.rows[0].name,
        coverUrl: result.rows[0].settings?.coverUrl || '',
        registrationFormSchema: normalizeRegistrationFormSchema(result.rows[0].registration_form_schema),
        organizationName: result.rows[0].organization_name,
        organizationBranding: result.rows[0].organization_branding || {},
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

    // Fetch current event to check organization plan limits
    const eventQuery = await db.query(
      `SELECT e.registration_form_schema, p.limits->>'allows_free_events' AS allows_free_events
       FROM events e
       JOIN organizations o ON e.organization_id = o.id
       JOIN plans p ON o.active_plan_id = p.id
       WHERE e.id = $1`,
      [eventId]
    );

    if (eventQuery.rows.length === 0) {
      throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
    }

    const allowsFreeEvents = eventQuery.rows[0].allows_free_events === 'true';
    const hasFileField = normalizedSchema.some(field => field.type === 'file');

    if (!allowsFreeEvents && hasFileField) {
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
