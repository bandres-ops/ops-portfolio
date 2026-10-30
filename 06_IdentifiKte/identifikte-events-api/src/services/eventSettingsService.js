const eventSettingsRepository = require('../repositories/EventSettingsRepository');
const { AppError } = require('../middleware/errorHandler');
const { validateBrandThemeInput } = require('../utils/brandTheme');
const { isDeepStrictEqual } = require('node:util');

const ALLOWED_SETTINGS_KEYS = [
  'capacity',
  'price',
  'email_sender',
  'coverUrl',
  'payment_methods',
  'allow_offline_payments',
  'logo_url',
  'whatsapp_enabled',
  'branding',
  'discoverable',
  'ticket_pricing_mode',
  'pricing_estimate_method',
];

const TICKET_PRICING_MODES = new Set(['final_price', 'base_plus_platform_fee']);
const isValidTicketPrice = (value) => {
  const price = Number(value);
  return Number.isFinite(price) && price >= 0 && price <= 100000000
    && Math.abs(Math.round(price * 100) / 100 - price) < 1e-8;
};
const sanitizeTicketTypes = (tickets) => {
  if (!Array.isArray(tickets) || tickets.length < 1 || tickets.length > 30) {
    throw new AppError('Debe configurarse entre 1 y 30 tipos de entrada', 400, 'VALIDATION_ERROR');
  }
  const ids = new Set();
  const names = new Set();
  return tickets.map((ticket) => {
    if (!ticket || typeof ticket !== 'object' || Array.isArray(ticket)) throw new AppError('Tipo de entrada no válido', 400, 'VALIDATION_ERROR');
    const id = String(ticket.id || '').trim();
    const name = String(ticket.name || '').trim();
    const price = Number(ticket.price);
    const quantity = Number(ticket.quantity);
    const mode = ticket.pricing_mode || 'final_price';
    const estimatedRate = ticket.estimated_rate == null || ticket.estimated_rate === '' ? null : Number(ticket.estimated_rate);
    const payoutPeriod = String(ticket.payout_period || '10-days');
    if (!id || id.length > 80 || ids.has(id) || !name || name.length > 80 || names.has(name.toLocaleLowerCase())
      || !isValidTicketPrice(price) || !Number.isSafeInteger(quantity) || quantity < 0
      || !TICKET_PRICING_MODES.has(mode) || (ticket.description != null && String(ticket.description).length > 200)
      || (estimatedRate !== null && (!Number.isFinite(estimatedRate) || estimatedRate < 0 || estimatedRate > 100))
      || !['35-days', '18-days', '10-days', 'instant'].includes(payoutPeriod)) {
      throw new AppError('Revisá el nombre, precio, cantidad y modalidad de cada entrada', 400, 'VALIDATION_ERROR');
    }
    ids.add(id);
    names.add(name.toLocaleLowerCase());
    return { id, name, description: String(ticket.description || '').trim(), price, quantity, pricing_mode: mode, payout_period: payoutPeriod, estimated_rate: estimatedRate, active: ticket.active !== false };
  });
};

const requireEvent = (event) => {
  if (!event) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  return event;
};

const normalizeCheckpoints = (checkpoints) => {
  if (!Array.isArray(checkpoints)) {
    throw new AppError('Checkpoints debe ser un array', 400, 'VALIDATION_ERROR');
  }

  const normalized = checkpoints.map((checkpoint) => ({
    id: checkpoint.id,
    name: checkpoint.name || 'Sin nombre',
    description: checkpoint.description || '',
    lat: Number(checkpoint.lat) || 0,
    lng: Number(checkpoint.lng) || 0,
    radius: Number(checkpoint.radius) || 50,
    // Explicit, optional link to the attendance roster. Never infer this from
    // names: legacy geographic and attendance points may be unrelated.
    ...(typeof checkpoint.attendanceControlId === 'string' && checkpoint.attendanceControlId.trim()
      ? { attendanceControlId: checkpoint.attendanceControlId.trim() }
      : {}),
  }));
  const linkedControlIds = normalized.map((checkpoint) => checkpoint.attendanceControlId).filter(Boolean);
  if (new Set(linkedControlIds).size !== linkedControlIds.length) {
    throw new AppError('Cada padrón de asistencia puede vincularse a un solo punto geográfico.', 400, 'DUPLICATE_ATTENDANCE_LINK');
  }
  return normalized;
};

const sanitizePaymentMethods = (incoming = {}, existing = {}) => {
  const paymentMethods = {};
  const allowedFields = {
    mercado_pago: ['enabled', 'public_key'],
    manual: ['enabled', 'alias', 'cbu', 'owner', 'instructions'],
  };

  for (const [provider, fields] of Object.entries(allowedFields)) {
    const incomingProvider = incoming?.[provider];
    const existingProvider = existing?.[provider];
    if (!incomingProvider && !existingProvider) continue;

    // Preserve legacy provider data already stored in settings. Incoming clients
    // can only change the named non-secret fields and the write-only access token.
    const value = { ...(existingProvider || {}) };
    for (const field of fields) {
      if (incomingProvider?.[field] !== undefined) value[field] = incomingProvider[field];
      else if (existingProvider?.[field] !== undefined) value[field] = existingProvider[field];
    }

    if (provider === 'mercado_pago') {
      const suppliedToken = typeof incomingProvider?.access_token === 'string'
        ? incomingProvider.access_token.trim()
        : '';
      const accessToken = suppliedToken || existingProvider?.access_token;
      if (accessToken) value.access_token = accessToken;
    }
    paymentMethods[provider] = value;
  }

  return paymentMethods;
};

const sanitizeSettings = (settings = {}, existingSettings = {}) => {
  if (settings.price !== undefined && settings.price !== null) {
    if (!isValidTicketPrice(settings.price)) {
      throw new AppError('El precio debe estar entre $0 y $100.000.000, con hasta dos decimales', 400, 'VALIDATION_ERROR');
    }
  }
  const sanitized = Object.fromEntries(
    ALLOWED_SETTINGS_KEYS
      .filter((key) => key !== 'payment_methods' && settings[key] !== undefined)
      .map((key) => [key, key === 'branding' ? { ...(settings[key] || {}), ...(settings[key]?.theme !== undefined ? { theme: validateBrandThemeInput(settings[key].theme) } : {}) } : settings[key]])
  );

  const integrationSettings = sanitizeIntegrationSettings(settings, existingSettings);
  if (settings.ticket_types !== undefined) sanitized.ticket_types = sanitizeTicketTypes(settings.ticket_types);
  if (settings.ticket_pricing_mode !== undefined) {
    if (!TICKET_PRICING_MODES.has(settings.ticket_pricing_mode)) {
      throw new AppError('La modalidad de precio no es válida', 400, 'VALIDATION_ERROR');
    }
    sanitized.ticket_pricing_mode = settings.ticket_pricing_mode;
  }
  if (settings.discoverable !== undefined) {
    if (typeof settings.discoverable !== 'boolean') {
      throw new AppError('La opción de descubrimiento debe ser verdadera o falsa', 400, 'VALIDATION_ERROR');
    }
    sanitized.discoverable = settings.discoverable;
  }
  if (integrationSettings.payment_methods !== undefined) {
    sanitized.payment_methods = integrationSettings.payment_methods;
  }
  return sanitized;
};

const sanitizeIntegrationSettings = (settings = {}, existingSettings = {}) => {
  const sanitized = { ...settings };
  if (settings.pricing_estimate_method !== undefined && !['manual_transfer', 'mercadopago'].includes(settings.pricing_estimate_method)) {
    throw new AppError('El medio de cobro de la estimación no es válido.', 400, 'VALIDATION_ERROR');
  }
  if (settings.price !== undefined && settings.price !== null) {
    if (!isValidTicketPrice(settings.price)) {
      throw new AppError('El precio debe estar entre $0 y $100.000.000, con hasta dos decimales', 400, 'VALIDATION_ERROR');
    }
  }
  if (settings.ticket_pricing_mode !== undefined && !TICKET_PRICING_MODES.has(settings.ticket_pricing_mode)) {
    throw new AppError('La modalidad de precio no es válida', 400, 'VALIDATION_ERROR');
  }
  if (settings.ticket_types !== undefined) sanitized.ticket_types = sanitizeTicketTypes(settings.ticket_types);
  if (settings.payment_methods !== undefined) {
    sanitized.payment_methods = sanitizePaymentMethods(settings.payment_methods, existingSettings.payment_methods);
  }
  return sanitized;
};

const withTicketSales = async (db, event) => {
  if (!event || !Array.isArray(event.settings?.ticket_types)) return event;
  const sales = await db.query(`SELECT COALESCE(additional_data->'ticket_pricing_snapshot'->>'ticket_type_id', ticket_type) AS ticket_key, COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND deleted_at IS NULL AND COALESCE(additional_data->'ticket_pricing_snapshot'->>'ticket_type_id', ticket_type) IS NOT NULL GROUP BY 1`, [event.id]);
  const counts = Object.fromEntries(sales.rows.map((row) => [row.ticket_key, Number(row.count)]));
  return { ...event, settings: { ...event.settings, ticket_types: event.settings.ticket_types.map((ticket) => ({ ...ticket, soldCount: counts[ticket.id] ?? counts[ticket.name] ?? 0 })) } };
};

const assertTicketTypeChangesSafe = async (db, eventId, existingSettings, nextSettings) => {
  if (!Array.isArray(nextSettings.ticket_types)) return;
  const previous = Array.isArray(existingSettings.ticket_types) ? existingSettings.ticket_types : [];
  const next = nextSettings.ticket_types;
  const ids = new Set(next.map((ticket) => ticket.id));
  const countFor = async (ticket) => {
    const result = await db.query(`SELECT COUNT(*)::int AS count FROM registrations WHERE event_id = $1 AND (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' = $2 OR (additional_data->'ticket_pricing_snapshot'->>'ticket_type_id' IS NULL AND ticket_type = $3)) AND deleted_at IS NULL`, [eventId, ticket.id, ticket.name]);
    return Number(result.rows[0]?.count || 0);
  };
  for (const ticket of previous) {
    if (!ids.has(ticket.id) && await countFor(ticket) > 0) throw new AppError(`La entrada "${ticket.name}" tiene inscripciones asociadas. Desactivala para conservar su historial.`, 409, 'TICKET_TYPE_HAS_HISTORY');
  }
  for (const ticket of next) {
    if (ticket.quantity < await countFor(ticket)) throw new AppError(`El cupo de "${ticket.name}" no puede ser menor que sus inscripciones existentes.`, 409, 'TICKET_CAPACITY_BELOW_SOLD');
  }
  if (next.reduce((sum, ticket) => sum + ticket.quantity, 0) > Number(nextSettings.capacity || 0)) throw new AppError('La suma de cupos por entrada supera la capacidad total del evento', 400, 'VALIDATION_ERROR');
  if (!next.some((ticket) => ticket.active !== false)) throw new AppError('Debe quedar al menos una entrada activa', 400, 'VALIDATION_ERROR');
};

const getCheckpoints = (db, eventId) =>
  eventSettingsRepository.getCheckpoints(db, eventId).then(requireEvent);

const updateCheckpoints = async (db, eventId, checkpoints) => {
  const normalized = normalizeCheckpoints(checkpoints);
  const controlIds = normalized.map((checkpoint) => checkpoint.attendanceControlId).filter(Boolean);
  if (controlIds.length) {
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (controlIds.some((id) => !uuidPattern.test(id))) {
      throw new AppError('El padrón asociado no es válido.', 400, 'INVALID_ATTENDANCE_LINK');
    }
    const linked = await db.query(
      `SELECT id FROM attendance_controls
       WHERE event_id=$1 AND organization_id=(SELECT organization_id FROM events_base WHERE id=$1)
         AND id=ANY($2::uuid[]) AND archived_at IS NULL`,
      [eventId, controlIds],
    );
    if (linked.rows.length !== controlIds.length) {
      throw new AppError('El padrón seleccionado no pertenece a este evento o ya no está disponible.', 400, 'INVALID_ATTENDANCE_LINK');
    }
  }
  const updated = await eventSettingsRepository.updateCheckpoints(
    db,
    eventId,
    normalized
  );
  return requireEvent(updated);
};

const getSettings = async (db, eventId) => withTicketSales(db, requireEvent(await eventSettingsRepository.getSettings(db, eventId)));

const updateSettings = async (db, eventId, settings, { canManagePayments = false } = {}) => {
  const existingEvent = requireEvent(await eventSettingsRepository.getEvent(db, eventId));
  const sanitizedSettings = sanitizeSettings(settings, existingEvent.settings || {});
  await assertTicketTypeChangesSafe(db, eventId, existingEvent.settings || {}, { ...(existingEvent.settings || {}), ...sanitizedSettings });
  if (sanitizedSettings.payment_methods !== undefined && !canManagePayments) {
    if (!isDeepStrictEqual(sanitizedSettings.payment_methods, existingEvent.settings?.payment_methods || {})) {
      throw new AppError('No tenes permisos para modificar la configuración de cobros', 403, 'FORBIDDEN');
    }
    delete sanitizedSettings.payment_methods;
  }
  const event = requireEvent(
    await eventSettingsRepository.updateSettings(db, eventId, sanitizedSettings)
  );
  return { existingEvent: await withTicketSales(db, existingEvent), event: await withTicketSales(db, event) };
};

module.exports = {
  ALLOWED_SETTINGS_KEYS,
  normalizeCheckpoints,
  sanitizeSettings,
  sanitizeTicketTypes,
  assertTicketTypeChangesSafe,
  sanitizeIntegrationSettings,
  sanitizePaymentMethods,
  getCheckpoints,
  updateCheckpoints,
  getSettings,
  updateSettings,
};
