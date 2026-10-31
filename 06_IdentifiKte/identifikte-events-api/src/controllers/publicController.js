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
const { assertEventRegistrationsOpen, isEventEnded } = require('../services/eventCompletion');
const { FRONTEND_URL } = require('../config/env');
const { normalizePriceMode } = require('../services/ticketPricing');

const mapPublicEvent = (event) => {
  const capacity = Number(event.capacity || 0);
  const occupiedSpots = Number(event.occupied_spots || 0);
  const manualPaymentsEnabled = event.settings?.payment_methods?.manual?.enabled === true || event.settings?.allow_offline_payments === true;
  const eventMpToken = event.settings?.payment_methods?.mercado_pago?.enabled === true
    && typeof event.settings?.payment_methods?.mercado_pago?.access_token === 'string'
    && event.settings.payment_methods.mercado_pago.access_token.trim();
  const paymentProvider = event.mp_connected || eventMpToken ? 'mercadopago' : manualPaymentsEnabled ? 'manual' : 'mercadopago';

  return {
    id: event.id,
    organization_id: event.organization_id,
    name: event.name,
    slug: event.slug,
    publicUrl: `${FRONTEND_URL.replace(/\/$/, '')}/public/event/${encodeURIComponent(event.slug)}`,
    description: event.description,
    registrationMode: event.registration_mode || 'custom',
    startDate: event.start_date,
    endDate: event.end_date,
    location: event.location,
    settings: toPublicEventSettings(event.settings || {}),
    registrationFormSchema: projectSchemaByMode(event.registration_form_schema, event.registration_mode),
    status: event.status,
    registrationClosed: isEventEnded(event),
    capacity,
    price: Number(event.price || 0),
    ticketPricingMode: normalizePriceMode(event.settings?.ticket_pricing_mode, { legacyDefault: true }),
    paymentProvider,
    occupiedSpots,
    availableSpots: Math.max(capacity - occupiedSpots, 0),
    feePercent: event.fee_percent == null ? null : Number(event.fee_percent),
    ticketTypes: Array.isArray(event.settings?.ticket_types) ? event.settings.ticket_types
      .filter((ticket) => ticket.active !== false)
      .map((ticket) => ({ id: ticket.id, name: ticket.name, description: ticket.description || '', quantity: Number(ticket.quantity), price: Number(ticket.price), pricingMode: ticket.pricing_mode, currency: event.org_currency || 'ARS', soldCount: Number(ticket.soldCount || 0), available: Math.max(0, Number(ticket.quantity) - Number(ticket.soldCount || 0)) })) : [],
  };
};

const loadPublicEventBySlug = async (slug, { includeFinished = true } = {}) => {
  const statuses = includeFinished ? ['active', 'finished', 'cancelled'] : ['active'];
  const statusPlaceholders = statuses.map((_, index) => `$${index + 2}`).join(', ');

  const result = await db.query(
    `
      SELECT
        e.id,
        e.organization_id,
        e.name,
        e.slug,
        e.description,
        e.start_date AT TIME ZONE 'UTC' AS start_date,
        e.end_date AT TIME ZONE 'UTC' AS end_date,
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
        , EXISTS (
          SELECT 1 FROM billing_details bd
          WHERE bd.organization_id = e.organization_id
            AND NULLIF(BTRIM(bd.mp_access_token), '') IS NOT NULL
        ) AS mp_connected
      FROM events e
      LEFT JOIN organizations o ON e.organization_id = o.id
      LEFT JOIN plans p ON o.active_plan_id = p.id
      WHERE (
          e.slug = $1
          OR (
            trim(both '-' from regexp_replace(
              lower(translate(e.name, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun')),
              '[^a-z0-9]+', '-', 'g'
            )) || '-' || right(e.id::text, 6)
          ) = $1
          OR (
            right(e.id::text, 6) = lower(right($1, 6))
            AND $1 ~* '-[0-9a-f]{6}$'
          )
        )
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
  const couponAvailability = await db.query(
    `SELECT EXISTS (
      SELECT 1 FROM event_coupons
      WHERE event_id = $1
        AND (valid_from IS NULL OR valid_from <= NOW())
        AND (valid_until IS NULL OR valid_until >= NOW())
        AND (usage_limit IS NULL OR times_used < usage_limit)
    ) AS has_discount_codes`,
    [row.id]
  );
  mappedEvent.hasDiscountCodes = couponAvailability.rows[0]?.has_discount_codes === true;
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
    res.set('Cache-Control', 'no-store');
    const { slug } = req.params;

    const event = await loadPublicEventBySlug(slug, { includeFinished: true });

    if (Array.isArray(event.settings?.ticket_types) && event.settings.ticket_types.length) {
      try {
        const sold = await db.query(`SELECT COALESCE(additional_data->'ticket_pricing_snapshot'->>'ticket_type_id', ticket_type) AS ticket_key, COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND payment_status IN ('paid','pending') AND deleted_at IS NULL GROUP BY 1`, [event.id]);
        const byType = new Map(sold.rows.map((row) => [row.ticket_key, Number(row.count)]));
        event.settings.ticket_types = event.settings.ticket_types.map((ticket) => ({ ...ticket, soldCount: byType.get(ticket.id) || byType.get(ticket.name) || 0 }));
        event.ticketTypes = event.ticketTypes.map((ticket) => ({ ...ticket, soldCount: byType.get(ticket.id) || byType.get(ticket.name) || 0, available: Math.max(0, ticket.quantity - (byType.get(ticket.id) || byType.get(ticket.name) || 0)) }));
        consumedOptions.ticket_type = Object.fromEntries(event.ticketTypes.map((ticket) => [ticket.name, ticket.soldCount]));
      } catch (_error) { /* Availability is revalidated under the event lock at checkout. */ }
    }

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

const createListDiscoverableEvents = (database = db) => async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 12);
    const search = String(req.query.search || '').trim();
    if (!Number.isInteger(page) || page < 1 || page > 10000
      || !Number.isInteger(limit) || limit < 1 || limit > 50
      || search.length > 100) {
      throw new AppError('Parámetros de búsqueda inválidos.', 400, 'VALIDATION_ERROR');
    }
    const params = [`%${search.replace(/[\\%_]/g, '\\$&')}%`, limit, (page - 1) * limit];
    const where = `e.status = 'active' AND e.deleted_at IS NULL
      AND COALESCE(e.settings->'discoverable', 'false'::jsonb) = 'true'::jsonb
      AND e.start_date >= (NOW() AT TIME ZONE 'UTC')
      AND (e.end_date IS NULL OR e.end_date >= (NOW() AT TIME ZONE 'UTC'))
      AND ($1 = '%%' OR e.name ILIKE $1 OR COALESCE(o.name, '') ILIKE $1)`;
    const [items, count] = await Promise.all([
      database.query(`SELECT e.id, e.name, e.slug, e.description,
          e.start_date AT TIME ZONE 'UTC' AS start_date, e.end_date AT TIME ZONE 'UTC' AS end_date,
          e.location, e.settings->>'coverImage' AS cover_image, e.settings->>'coverUrl' AS cover_url,
          COALESCE(NULLIF(e.settings->>'capacity','')::int,0) AS capacity, e.occupied_spots,
          COALESCE(NULLIF(e.settings->>'price','')::numeric,0) AS price,
          o.name AS organization_name, COALESCE(o.branding->>'logo_url',o.branding->>'logoUrl') AS organization_logo,
          COALESCE(o.currency,'ARS') AS currency
        FROM events_base e JOIN organizations o ON o.id=e.organization_id
        WHERE ${where}
        ORDER BY e.start_date ASC, e.id ASC LIMIT $2 OFFSET $3`, params),
      database.query(`SELECT COUNT(*)::int AS total FROM events_base e JOIN organizations o ON o.id=e.organization_id WHERE ${where}`, [params[0]])
    ]);
    const total = Number(count.rows[0]?.total || 0);
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { events: items.rows.map((row) => ({
      id: row.id, name: row.name, slug: row.slug, description: row.description,
      publicUrl: `${FRONTEND_URL.replace(/\/$/, '')}/public/event/${encodeURIComponent(row.slug)}`,
      startDate: row.start_date, endDate: row.end_date,
      location: typeof row.location === 'string' ? row.location : row.location?.name || row.location?.address || null,
      coverImage: row.cover_image || row.cover_url || null,
      capacity: Number(row.capacity || 0), occupiedSpots: Number(row.occupied_spots || 0),
      availableSpots: Math.max(Number(row.capacity || 0) - Number(row.occupied_spots || 0), 0),
      price: Number(row.price || 0), currency: row.currency,
      organization: { name: row.organization_name, logo: row.organization_logo },
    })), pagination: { page, limit, total, pages: Math.ceil(total / limit), hasMore: page * limit < total } } });
  } catch (error) { next(error); }
};
const listDiscoverableEvents = createListDiscoverableEvents();

const createPublicUploadAuthorization = (resolveEvent = loadPublicEventBySlug) => async (req, _res, next) => {
  try {
    const event = await resolveEvent(req.params.slug, { includeFinished: true });
    assertEventRegistrationsOpen(event);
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

const ensurePublicUploadEventOpen = (req, _res, next) => {
  try {
    assertEventRegistrationsOpen(req.publicUploadEvent);
    return next();
  } catch (error) {
    return next(error);
  }
};

const uploadPublicFile = async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Check if event exists and is active
    const event = req.publicUploadEvent || await loadPublicEventBySlug(slug, { includeFinished: false });
    assertEventRegistrationsOpen(event);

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
  listDiscoverableEvents,
  createListDiscoverableEvents,
  loadPublicEventBySlug,
  authorizePublicUpload,
  ensurePublicUploadEventOpen,
  createPublicUploadAuthorization,
  uploadPublicFile,
  getRegistrationStatus,
};

          )
        )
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
  const couponAvailability = await db.query(
    `SELECT EXISTS (
      SELECT 1 FROM event_coupons
      WHERE event_id = $1
        AND (valid_from IS NULL OR valid_from <= NOW())
        AND (valid_until IS NULL OR valid_until >= NOW())
        AND (usage_limit IS NULL OR times_used < usage_limit)
    ) AS has_discount_codes`,
    [row.id]
  );
  mappedEvent.hasDiscountCodes = couponAvailability.rows[0]?.has_discount_codes === true;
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
    res.set('Cache-Control', 'no-store');
    const { slug } = req.params;

    const event = await loadPublicEventBySlug(slug, { includeFinished: true });

    if (Array.isArray(event.settings?.ticket_types) && event.settings.ticket_types.length) {
      try {
        const sold = await db.query(`SELECT COALESCE(additional_data->'ticket_pricing_snapshot'->>'ticket_type_id', ticket_type) AS ticket_key, COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND payment_status IN ('paid','pending') AND deleted_at IS NULL GROUP BY 1`, [event.id]);
        const byType = new Map(sold.rows.map((row) => [row.ticket_key, Number(row.count)]));
        event.settings.ticket_types = event.settings.ticket_types.map((ticket) => ({ ...ticket, soldCount: byType.get(ticket.id) || byType.get(ticket.name) || 0 }));
        event.ticketTypes = event.ticketTypes.map((ticket) => ({ ...ticket, soldCount: byType.get(ticket.id) || byType.get(ticket.name) || 0, available: Math.max(0, ticket.quantity - (byType.get(ticket.id) || byType.get(ticket.name) || 0)) }));
        consumedOptions.ticket_type = Object.fromEntries(event.ticketTypes.map((ticket) => [ticket.name, ticket.soldCount]));
      } catch (_error) { /* Availability is revalidated under the event lock at checkout. */ }
    }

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

const createListDiscoverableEvents = (database = db) => async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 12);
    const search = String(req.query.search || '').trim();
    if (!Number.isInteger(page) || page < 1 || page > 10000
      || !Number.isInteger(limit) || limit < 1 || limit > 50
      || search.length > 100) {
      throw new AppError('Parámetros de búsqueda inválidos.', 400, 'VALIDATION_ERROR');
    }
    const params = [`%${search.replace(/[\\%_]/g, '\\$&')}%`, limit, (page - 1) * limit];
    const where = `e.status = 'active' AND e.deleted_at IS NULL
      AND COALESCE(e.settings->'discoverable', 'false'::jsonb) = 'true'::jsonb
      AND e.start_date >= (NOW() AT TIME ZONE 'UTC')
      AND (e.end_date IS NULL OR e.end_date >= (NOW() AT TIME ZONE 'UTC'))
      AND ($1 = '%%' OR e.name ILIKE $1 OR COALESCE(o.name, '') ILIKE $1)`;
    const [items, count] = await Promise.all([
      database.query(`SELECT e.id, e.name, e.slug, e.description,
          e.start_date AT TIME ZONE 'UTC' AS start_date, e.end_date AT TIME ZONE 'UTC' AS end_date,
          e.location, e.settings->>'coverImage' AS cover_image, e.settings->>'coverUrl' AS cover_url,
          COALESCE(NULLIF(e.settings->>'capacity','')::int,0) AS capacity, e.occupied_spots,
          COALESCE(NULLIF(e.settings->>'price','')::numeric,0) AS price,
          o.name AS organization_name, COALESCE(o.branding->>'logo_url',o.branding->>'logoUrl') AS organization_logo,
          COALESCE(o.currency,'ARS') AS currency
        FROM events_base e JOIN organizations o ON o.id=e.organization_id
        WHERE ${where}
        ORDER BY e.start_date ASC, e.id ASC LIMIT $2 OFFSET $3`, params),
      database.query(`SELECT COUNT(*)::int AS total FROM events_base e JOIN organizations o ON o.id=e.organization_id WHERE ${where}`, [params[0]])
    ]);
    const total = Number(count.rows[0]?.total || 0);
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { events: items.rows.map((row) => ({
      id: row.id, name: row.name, slug: row.slug, description: row.description,
      publicUrl: `${FRONTEND_URL.replace(/\/$/, '')}/public/event/${encodeURIComponent(row.slug)}`,
      startDate: row.start_date, endDate: row.end_date,
      location: typeof row.location === 'string' ? row.location : row.location?.name || row.location?.address || null,
      coverImage: row.cover_image || row.cover_url || null,
      capacity: Number(row.capacity || 0), occupiedSpots: Number(row.occupied_spots || 0),
      availableSpots: Math.max(Number(row.capacity || 0) - Number(row.occupied_spots || 0), 0),
      price: Number(row.price || 0), currency: row.currency,
      organization: { name: row.organization_name, logo: row.organization_logo },
    })), pagination: { page, limit, total, pages: Math.ceil(total / limit), hasMore: page * limit < total } } });
  } catch (error) { next(error); }
};
const listDiscoverableEvents = createListDiscoverableEvents();

const createPublicUploadAuthorization = (resolveEvent = loadPublicEventBySlug) => async (req, _res, next) => {
  try {
    const event = await resolveEvent(req.params.slug, { includeFinished: true });
    assertEventRegistrationsOpen(event);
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

const ensurePublicUploadEventOpen = (req, _res, next) => {
  try {
    assertEventRegistrationsOpen(req.publicUploadEvent);
    return next();
  } catch (error) {
    return next(error);
  }
};

const uploadPublicFile = async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Check if event exists and is active
    const event = req.publicUploadEvent || await loadPublicEventBySlug(slug, { includeFinished: false });
    assertEventRegistrationsOpen(event);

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
  listDiscoverableEvents,
  createListDiscoverableEvents,
  loadPublicEventBySlug,
  authorizePublicUpload,
  ensurePublicUploadEventOpen,
  createPublicUploadAuthorization,
  uploadPublicFile,
  getRegistrationStatus,
};

          )
        )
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
  const couponAvailability = await db.query(
    `SELECT EXISTS (
      SELECT 1 FROM event_coupons
      WHERE event_id = $1
        AND (valid_from IS NULL OR valid_from <= NOW())
        AND (valid_until IS NULL OR valid_until >= NOW())
        AND (usage_limit IS NULL OR times_used < usage_limit)
    ) AS has_discount_codes`,
    [row.id]
  );
  mappedEvent.hasDiscountCodes = couponAvailability.rows[0]?.has_discount_codes === true;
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
    res.set('Cache-Control', 'no-store');
    const { slug } = req.params;

    const event = await loadPublicEventBySlug(slug, { includeFinished: true });

    if (Array.isArray(event.settings?.ticket_types) && event.settings.ticket_types.length) {
      try {
        const sold = await db.query(`SELECT COALESCE(additional_data->'ticket_pricing_snapshot'->>'ticket_type_id', ticket_type) AS ticket_key, COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND payment_status IN ('paid','pending') AND deleted_at IS NULL GROUP BY 1`, [event.id]);
        const byType = new Map(sold.rows.map((row) => [row.ticket_key, Number(row.count)]));
        event.settings.ticket_types = event.settings.ticket_types.map((ticket) => ({ ...ticket, soldCount: byType.get(ticket.id) || byType.get(ticket.name) || 0 }));
        event.ticketTypes = event.ticketTypes.map((ticket) => ({ ...ticket, soldCount: byType.get(ticket.id) || byType.get(ticket.name) || 0, available: Math.max(0, ticket.quantity - (byType.get(ticket.id) || byType.get(ticket.name) || 0)) }));
        consumedOptions.ticket_type = Object.fromEntries(event.ticketTypes.map((ticket) => [ticket.name, ticket.soldCount]));
      } catch (_error) { /* Availability is revalidated under the event lock at checkout. */ }
    }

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

const createListDiscoverableEvents = (database = db) => async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 12);
    const search = String(req.query.search || '').trim();
    if (!Number.isInteger(page) || page < 1 || page > 10000
      || !Number.isInteger(limit) || limit < 1 || limit > 50
      || search.length > 100) {
      throw new AppError('Parámetros de búsqueda inválidos.', 400, 'VALIDATION_ERROR');
    }
    const params = [`%${search.replace(/[\\%_]/g, '\\$&')}%`, limit, (page - 1) * limit];
    const where = `e.status = 'active' AND e.deleted_at IS NULL
      AND COALESCE(e.settings->'discoverable', 'false'::jsonb) = 'true'::jsonb
      AND e.start_date >= (NOW() AT TIME ZONE 'UTC')
      AND (e.end_date IS NULL OR e.end_date >= (NOW() AT TIME ZONE 'UTC'))
      AND ($1 = '%%' OR e.name ILIKE $1 OR COALESCE(o.name, '') ILIKE $1)`;
    const [items, count] = await Promise.all([
      database.query(`SELECT e.id, e.name, e.slug, e.description,
          e.start_date AT TIME ZONE 'UTC' AS start_date, e.end_date AT TIME ZONE 'UTC' AS end_date,
          e.location, e.settings->>'coverImage' AS cover_image, e.settings->>'coverUrl' AS cover_url,
          COALESCE(NULLIF(e.settings->>'capacity','')::int,0) AS capacity, e.occupied_spots,
          COALESCE(NULLIF(e.settings->>'price','')::numeric,0) AS price,
          o.name AS organization_name, COALESCE(o.branding->>'logo_url',o.branding->>'logoUrl') AS organization_logo,
          COALESCE(o.currency,'ARS') AS currency
        FROM events_base e JOIN organizations o ON o.id=e.organization_id
        WHERE ${where}
        ORDER BY e.start_date ASC, e.id ASC LIMIT $2 OFFSET $3`, params),
      database.query(`SELECT COUNT(*)::int AS total FROM events_base e JOIN organizations o ON o.id=e.organization_id WHERE ${where}`, [params[0]])
    ]);
    const total = Number(count.rows[0]?.total || 0);
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { events: items.rows.map((row) => ({
      id: row.id, name: row.name, slug: row.slug, description: row.description,
      publicUrl: `${FRONTEND_URL.replace(/\/$/, '')}/public/event/${encodeURIComponent(row.slug)}`,
      startDate: row.start_date, endDate: row.end_date,
      location: typeof row.location === 'string' ? row.location : row.location?.name || row.location?.address || null,
      coverImage: row.cover_image || row.cover_url || null,
      capacity: Number(row.capacity || 0), occupiedSpots: Number(row.occupied_spots || 0),
      availableSpots: Math.max(Number(row.capacity || 0) - Number(row.occupied_spots || 0), 0),
      price: Number(row.price || 0), currency: row.currency,
      organization: { name: row.organization_name, logo: row.organization_logo },
    })), pagination: { page, limit, total, pages: Math.ceil(total / limit), hasMore: page * limit < total } } });
  } catch (error) { next(error); }
};
const listDiscoverableEvents = createListDiscoverableEvents();

const createPublicUploadAuthorization = (resolveEvent = loadPublicEventBySlug) => async (req, _res, next) => {
  try {
    const event = await resolveEvent(req.params.slug, { includeFinished: true });
    assertEventRegistrationsOpen(event);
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

const ensurePublicUploadEventOpen = (req, _res, next) => {
  try {
    assertEventRegistrationsOpen(req.publicUploadEvent);
    return next();
  } catch (error) {
    return next(error);
  }
};

const uploadPublicFile = async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Check if event exists and is active
    const event = req.publicUploadEvent || await loadPublicEventBySlug(slug, { includeFinished: false });
    assertEventRegistrationsOpen(event);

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
  listDiscoverableEvents,
  createListDiscoverableEvents,
  loadPublicEventBySlug,
  authorizePublicUpload,
  ensurePublicUploadEventOpen,
  createPublicUploadAuthorization,
  uploadPublicFile,
  getRegistrationStatus,
};

          )
        )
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
  const couponAvailability = await db.query(
    `SELECT EXISTS (
      SELECT 1 FROM event_coupons
      WHERE event_id = $1
        AND (valid_from IS NULL OR valid_from <= NOW())
        AND (valid_until IS NULL OR valid_until >= NOW())
        AND (usage_limit IS NULL OR times_used < usage_limit)
    ) AS has_discount_codes`,
    [row.id]
  );
  mappedEvent.hasDiscountCodes = couponAvailability.rows[0]?.has_discount_codes === true;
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
    res.set('Cache-Control', 'no-store');
    const { slug } = req.params;

    const event = await loadPublicEventBySlug(slug, { includeFinished: true });

    if (Array.isArray(event.settings?.ticket_types) && event.settings.ticket_types.length) {
      try {
        const sold = await db.query(`SELECT COALESCE(additional_data->'ticket_pricing_snapshot'->>'ticket_type_id', ticket_type) AS ticket_key, COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND payment_status IN ('paid','pending') AND deleted_at IS NULL GROUP BY 1`, [event.id]);
        const byType = new Map(sold.rows.map((row) => [row.ticket_key, Number(row.count)]));
        event.settings.ticket_types = event.settings.ticket_types.map((ticket) => ({ ...ticket, soldCount: byType.get(ticket.id) || byType.get(ticket.name) || 0 }));
        event.ticketTypes = event.ticketTypes.map((ticket) => ({ ...ticket, soldCount: byType.get(ticket.id) || byType.get(ticket.name) || 0, available: Math.max(0, ticket.quantity - (byType.get(ticket.id) || byType.get(ticket.name) || 0)) }));
        consumedOptions.ticket_type = Object.fromEntries(event.ticketTypes.map((ticket) => [ticket.name, ticket.soldCount]));
      } catch (_error) { /* Availability is revalidated under the event lock at checkout. */ }
    }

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

const createListDiscoverableEvents = (database = db) => async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 12);
    const search = String(req.query.search || '').trim();
    if (!Number.isInteger(page) || page < 1 || page > 10000
      || !Number.isInteger(limit) || limit < 1 || limit > 50
      || search.length > 100) {
      throw new AppError('Parámetros de búsqueda inválidos.', 400, 'VALIDATION_ERROR');
    }
    const params = [`%${search.replace(/[\\%_]/g, '\\$&')}%`, limit, (page - 1) * limit];
    const where = `e.status = 'active' AND e.deleted_at IS NULL
      AND COALESCE(e.settings->'discoverable', 'false'::jsonb) = 'true'::jsonb
      AND e.start_date >= (NOW() AT TIME ZONE 'UTC')
      AND (e.end_date IS NULL OR e.end_date >= (NOW() AT TIME ZONE 'UTC'))
      AND ($1 = '%%' OR e.name ILIKE $1 OR COALESCE(o.name, '') ILIKE $1)`;
    const [items, count] = await Promise.all([
      database.query(`SELECT e.id, e.name, e.slug, e.description,
          e.start_date AT TIME ZONE 'UTC' AS start_date, e.end_date AT TIME ZONE 'UTC' AS end_date,
          e.location, e.settings->>'coverImage' AS cover_image, e.settings->>'coverUrl' AS cover_url,
          COALESCE(NULLIF(e.settings->>'capacity','')::int,0) AS capacity, e.occupied_spots,
          COALESCE(NULLIF(e.settings->>'price','')::numeric,0) AS price,
          o.name AS organization_name, COALESCE(o.branding->>'logo_url',o.branding->>'logoUrl') AS organization_logo,
          COALESCE(o.currency,'ARS') AS currency
        FROM events_base e JOIN organizations o ON o.id=e.organization_id
        WHERE ${where}
        ORDER BY e.start_date ASC, e.id ASC LIMIT $2 OFFSET $3`, params),
      database.query(`SELECT COUNT(*)::int AS total FROM events_base e JOIN organizations o ON o.id=e.organization_id WHERE ${where}`, [params[0]])
    ]);
    const total = Number(count.rows[0]?.total || 0);
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: { events: items.rows.map((row) => ({
      id: row.id, name: row.name, slug: row.slug, description: row.description,
      publicUrl: `${FRONTEND_URL.replace(/\/$/, '')}/public/event/${encodeURIComponent(row.slug)}`,
      startDate: row.start_date, endDate: row.end_date,
      location: typeof row.location === 'string' ? row.location : row.location?.name || row.location?.address || null,
      coverImage: row.cover_image || row.cover_url || null,
      capacity: Number(row.capacity || 0), occupiedSpots: Number(row.occupied_spots || 0),
      availableSpots: Math.max(Number(row.capacity || 0) - Number(row.occupied_spots || 0), 0),
      price: Number(row.price || 0), currency: row.currency,
      organization: { name: row.organization_name, logo: row.organization_logo },
    })), pagination: { page, limit, total, pages: Math.ceil(total / limit), hasMore: page * limit < total } } });
  } catch (error) { next(error); }
};
const listDiscoverableEvents = createListDiscoverableEvents();

const createPublicUploadAuthorization = (resolveEvent = loadPublicEventBySlug) => async (req, _res, next) => {
  try {
    const event = await resolveEvent(req.params.slug, { includeFinished: true });
    assertEventRegistrationsOpen(event);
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

const ensurePublicUploadEventOpen = (req, _res, next) => {
  try {
    assertEventRegistrationsOpen(req.publicUploadEvent);
    return next();
  } catch (error) {
    return next(error);
  }
};

const uploadPublicFile = async (req, res, next) => {
  try {
    const { slug } = req.params;
    
    // Check if event exists and is active
    const event = req.publicUploadEvent || await loadPublicEventBySlug(slug, { includeFinished: false });
    assertEventRegistrationsOpen(event);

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
  listDiscoverableEvents,
  createListDiscoverableEvents,
  loadPublicEventBySlug,
  authorizePublicUpload,
  ensurePublicUploadEventOpen,
  createPublicUploadAuthorization,
  uploadPublicFile,
  getRegistrationStatus,
};
