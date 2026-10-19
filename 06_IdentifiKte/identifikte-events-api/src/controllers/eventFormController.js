const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const {
  normalizeRegistrationFormSchema,
} = require('../services/registrationFormSchema');
const { hasFeature, hasFeatureFromLimits, createFeatureUnavailableError } = require('../services/billing/featureEntitlementService');
const { resolveEffectiveBranding } = require('../services/brandingResolver');

const getSchemaFields = (schema) => (schema?.sections || []).flatMap((section) => section.fields || []);
const PROTECTED_REGISTRATION_FIELD_KEYS = new Set(['full_name', 'email', 'phone', 'password']);

const getRequestedFieldKeys = (schema) => {
  const fields = Array.isArray(schema?.sections)
    ? schema.sections.flatMap((section) => Array.isArray(section?.fields) ? section.fields : [])
    : (Array.isArray(schema?.fields) ? schema.fields : []);
  return new Set(fields.map((field) => String(field?.key || '').trim()).filter(Boolean));
};

const getRemovedProtectedFieldKeys = (currentSchema, requestedSchema) => {
  const currentKeys = new Set(getSchemaFields(currentSchema).map((field) => field.key));
  const requestedKeys = getRequestedFieldKeys(requestedSchema);
  return [...PROTECTED_REGISTRATION_FIELD_KEYS].filter((key) => currentKeys.has(key) && !requestedKeys.has(key));
};

const getFieldMatch = (field, currentFields) => currentFields.find((current) => (
  (field.id && current.id === field.id)
    || (field.key && current.key === field.key)
));

const getFileFieldDelta = (currentSchema, requestedSchema) => {
  const currentFields = getSchemaFields(currentSchema);
  const requestedFields = getSchemaFields(requestedSchema);
  const currentFileFields = currentFields.filter((field) => field.type === 'file');
  const newFileFields = requestedFields.filter((field) => {
    if (field.type !== 'file') return false;
    const match = getFieldMatch(field, currentFields);
    return !match || match.type !== 'file';
  });
  const removedHistoricalFileFields = currentFileFields.filter((field) => !getFieldMatch(field, requestedFields));
  const changedHistoricalFileFields = requestedFields.filter((field) => {
    if (field.type !== 'file') return false;
    const match = getFieldMatch(field, currentFields);
    return match?.type === 'file'
      && (field.key !== match.key || field.accept !== match.accept);
  });

  return { newFileFields, removedHistoricalFileFields, changedHistoricalFileFields };
};

const getEventRegistrationFormSchema = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const result = await db.query(
      `SELECT e.id, e.organization_id, e.slug, e.name, e.settings, e.registration_form_schema, e.registration_mode,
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
        branding: resolveEffectiveBranding({ organization: { name: row.organization_name, branding: row.organization_branding || {} }, event: row, capabilities: { whiteLabel: await hasFeature(row.organization_id, row.id, 'WHITE_LABEL') } }),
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
    const currentSchema = normalizeRegistrationFormSchema(eventQuery.rows[0].registration_form_schema);
    const removedProtectedFields = getRemovedProtectedFieldKeys(currentSchema, registrationFormSchema);
    if (registrationFormSchema && removedProtectedFields.length > 0) {
      throw new AppError(
        'No se pueden quitar los campos necesarios para identificar la inscripción o permitir el acceso del participante: nombre, email, teléfono y contraseña.',
        400,
        'REQUIRED_FORM_FIELDS_PROTECTED',
        { fields: removedProtectedFields }
      );
    }
    const fileFieldDelta = getFileFieldDelta(currentSchema, normalizedSchema);
    const hasAdvancedFormFeatures = normalizedSchema.sections?.length > 1
      || normalizedSchema.fields.some(field => field.logic || field.richText);

    if (!hasFeatureFromLimits(limits, 'ADVANCED_FORMS') && hasAdvancedFormFeatures) {
      throw createFeatureUnavailableError('ADVANCED_FORMS');
    }
    if (!hasFeatureFromLimits(limits, 'FILE_UPLOADS') && fileFieldDelta.newFileFields.length > 0) {
      throw createFeatureUnavailableError('FILE_UPLOADS', 'FILE_UPLOADS_REQUIRED', 'Tu configuración actual no permite agregar nuevos campos de archivo. Los campos históricos se conservan.');
    }
    if (!hasFeatureFromLimits(limits, 'FILE_UPLOADS') && fileFieldDelta.removedHistoricalFileFields.length > 0) {
      throw createFeatureUnavailableError('FILE_UPLOADS', 'HISTORICAL_FILE_FIELD_PRESERVATION_REQUIRED', 'Los campos de archivo históricos se conservan para proteger sus respuestas existentes.');
    }
    if (!hasFeatureFromLimits(limits, 'FILE_UPLOADS') && fileFieldDelta.changedHistoricalFileFields.length > 0) {
      throw createFeatureUnavailableError('FILE_UPLOADS', 'HISTORICAL_FILE_FIELD_IMMUTABLE', 'La configuración técnica de un campo de archivo histórico no puede modificarse con la configuración actual.');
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
  getRequestedFieldKeys,
  getRemovedProtectedFieldKeys,
  getFileFieldDelta,
  getEventRegistrationFormSchema,
  updateEventRegistrationFormSchema,
};
