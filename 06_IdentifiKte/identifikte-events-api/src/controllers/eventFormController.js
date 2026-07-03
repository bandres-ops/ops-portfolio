const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const {
  normalizeRegistrationFormSchema,
} = require('../services/registrationFormSchema');

const getEventRegistrationFormSchema = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `SELECT id, slug, name, settings, registration_form_schema
       FROM events
       WHERE id = $1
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
