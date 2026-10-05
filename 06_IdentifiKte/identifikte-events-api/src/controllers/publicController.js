const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { normalizeRegistrationFormSchema, projectSchemaByMode } = require('../services/registrationFormSchema');
const { getConsumedOptions } = require('../services/registrationCore');
const { resolveEventBillingContext } = require('../services/billing/planResolutionService');
const { hasFeature } = require('../services/billing/featureEntitlementService');
const { CLASSIFICATIONS, createStoredFile } = require('../services/storedFileService');
const { runWithTenantContext } = require('../middleware/tenantContext');
const { resolveEffectiveBranding } = require('../services/brandingResolver');
const { toPublicEventSettings, toPublicBranding } = require('../dtos/eventSettingsDto');

const mapPublicEvent = (event) => {
  const capacity = Number(event.capacity || 0);
  const occupiedSpots = Number(event.occupied_spots || 0);

  return {
    id: event.id,
    organization_id: event.organization_id,
    name: event.name,
    slug: event.slug,
    description: event.description,
    startDate: event.start_date,
    endDate: event.end_date,
    location: event.location,
    settings: toPublicEventSettings(event.settings || {}),
    registrationFormSchema: projectSchemaByMode(event.registration_form_schema, event.registration_mode),
    status: event.status,
    capacity,
    price: Number(event.price || 0),
    occupiedSpots,
    availableSpots: Math.max(capacity - occupiedSpots, 0),
    feePercent: Number(event.fee_percent || 8),
  };
};

const loadPublicEventBySlug = async (slug, { includeFinished = true } = {}) => {
  const statuses = includeFinished ? ['active', 'finished'] : ['active'];
  const statusPlaceholders = statuses.map((_, index) => `$${index + 2}`).join(', ');

  const result = await db.query(
    `
      SELECT
        e.id,
        e.organization_id,
        e.name,
        e.slug,
        e.description,
        e.start_date,
        e.end_date,
        e.location,
        e.settings,
        e.registration_form_schema,
        e.registration_mode,
        e.status,
        COALESCE(NULLIF(e.settings->>'capacity', '')::int, 0) AS capacity,
        COALESCE(NULLIF(e.settings->>'price', '')::numeric, 0) AS price,
        e.occupied_spots,
        o.name as org_name,
        o.branding as org_branding,
        o.custom_domain,
        o.custom_domain_status,
        o.custom_domain_verified_at,
        o.email_settings as org_email_settings,
        o.currency as org_currency,
        COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent
      FROM events e
      LEFT JOIN organizations o ON e.organization_id = o.id
      LEFT JOIN plans p ON o.active_plan_id = p.id
      WHERE e.slug = $1
        AND e.status IN (${statusPlaceholders})
      LIMIT 1
    `,
    [slug, ...statuses]
  );

  if (result.rows.length === 0) {
    throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  }
  const row = result.rows[0];

  const billingContext = await resolveEventBillingContext(row.id);
  row.fee_percent = billingContext.feePercent;

  const mappedEvent = mapPublicEvent(row);
  const whiteLabel = await hasFeature(row.organization_id, row.id, 'WHITE_LABEL');
  mappedEvent.entitlements = {
    fileUploads: await hasFeature(row.organization_id, row.id, 'FILE_UPLOADS'),
  };
  mappedEvent.organization = {
    name: row.org_name,
    branding: toPublicBranding(row.org_branding || {}),
    currency: row.org_currency || 'ARS',
    customDomain: whiteLabel && row.custom_domain_status === 'ACTIVE' && row.custom_domain_verified_at
      ? { domain: row.custom_domain, status: row.custom_domain_status }
      : null,
  };
  mappedEvent.branding = resolveEffectiveBranding({ organization: { name: row.org_name, branding: row.org_branding || {} }, event: row, capabilities: { whiteLabel } });
  
  return mappedEvent;
};

const getPublicEventBySlug = async (req, res, next) => {
  try {
    const { slug } = req.params;

    const event = await loadPublicEventBySlug(slug, { includeFinished: true });

    // Fetch consumed option counts so the frontend can show sold-out options
    let consumedOptions = {};
    try {
      consumedOptions = await getConsumedOptions(db, event.id);
    } catch (err) {
      // Non-critical: if this fails, the form still works (just without sold-out indicators)
    }

    res.json({
      success: true,
      data: {
        event,
        consumedOptions,
      },
    });
  } catch (err) {
    next(err);
  }
};

const createPublicUploadAuthorization = (resolveEvent = loadPublicEventBySlug) => async (req, _res, next) => {
  try {
    const event = await resolveEvent(req.params.slug, { includeFinished: false });
    if (!event.entitlements?.fileUploads) {
      throw new AppError('El plan de esta organización no permite adjuntar archivos. Por favor contacta al organizador.', 403, 'PLAN_LIMIT_EXCEEDED');
    }
    req.publicUploadEvent = event;
    return next();
  } catch (error) {
    return next(error);
  }
};
const authorizePublicUpload = createPublicUploadAuthorization();

const uploadPublicFile = async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Check if event exists and is active
    const event = req.publicUploadEvent || await loadPublicEventBySlug(slug, { includeFinished: false });

    // Public uploads use FILE_UPLOADS independently from FREE_EVENTS.
    const allowsFileUploads = event.entitlements?.fileUploads ?? await hasFeature(event.organization_id, event.id, 'FILE_UPLOADS');

    if (!allowsFileUploads) {
      throw new AppError('El plan de esta organización no permite adjuntar archivos. Por favor contacta al organizador.', 403, 'PLAN_LIMIT_EXCEEDED');
    }

    if (!req.file) {
      throw new AppError('No se ha subido ningún archivo', 400, 'BAD_REQUEST');
    }

    const fileMetadata = await runWithTenantContext({ organizationId: event.organization_id }, () => createStoredFile({
      organizationId: event.organization_id,
      eventId: event.id,
      storageProvider: req.file.storageProvider || (process.env.STORAGE_PROVIDER || 'local').toLowerCase(),
      objectKey: req.file.storageKey,
      classification: CLASSIFICATIONS.SENSITIVE_PRIVATE,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
    }));
    req.file.storagePersisted = true;

    // The returned URL is an API path, never a provider public URL.
    const fileUrl = req.file.publicUrl || `/uploads/${req.file.filename}`;

    res.json({
      success: true,
      data: {
        url: fileUrl,
        fileId: fileMetadata.id,
      },
    });
  } catch (err) {
    next(err);
  }
};

const getRegistrationStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { email } = req.query;

    if (!email) {
      throw new AppError('El correo electrónico es requerido para consultar el estado', 400, 'BAD_REQUEST');
    }

    const result = await db.query(
      "SELECT payment_status, additional_data->>'mp_status' as mp_status FROM registrations WHERE id = $1 AND email = $2 LIMIT 1",
      [id, String(email).trim().toLowerCase()]
    );

    if (result.rows.length === 0) {
      throw new AppError('Inscripción no encontrada o correo incorrecto', 404, 'NOT_FOUND');
    }

    res.json({
      success: true,
      data: {
        payment_status: result.rows[0].payment_status,
        mp_status: result.rows[0].mp_status
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getPublicEventBySlug,
  loadPublicEventBySlug,
  authorizePublicUpload,
  createPublicUploadAuthorization,
  uploadPublicFile,
  getRegistrationStatus,
};
