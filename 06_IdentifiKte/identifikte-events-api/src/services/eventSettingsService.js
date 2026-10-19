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
];

const requireEvent = (event) => {
  if (!event) throw new AppError('Evento no encontrado', 404, 'NOT_FOUND');
  return event;
};

const normalizeCheckpoints = (checkpoints) => {
  if (!Array.isArray(checkpoints)) {
    throw new AppError('Checkpoints debe ser un array', 400, 'VALIDATION_ERROR');
  }

  return checkpoints.map((checkpoint) => ({
    id: checkpoint.id,
    name: checkpoint.name || 'Sin nombre',
    description: checkpoint.description || '',
    lat: Number(checkpoint.lat) || 0,
    lng: Number(checkpoint.lng) || 0,
    radius: Number(checkpoint.radius) || 50,
  }));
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
  const sanitized = Object.fromEntries(
    ALLOWED_SETTINGS_KEYS
      .filter((key) => key !== 'payment_methods' && settings[key] !== undefined)
      .map((key) => [key, key === 'branding' ? { ...(settings[key] || {}), ...(settings[key]?.theme !== undefined ? { theme: validateBrandThemeInput(settings[key].theme) } : {}) } : settings[key]])
  );

  const integrationSettings = sanitizeIntegrationSettings(settings, existingSettings);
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
  if (settings.payment_methods !== undefined) {
    sanitized.payment_methods = sanitizePaymentMethods(settings.payment_methods, existingSettings.payment_methods);
  }
  return sanitized;
};

const getCheckpoints = (db, eventId) =>
  eventSettingsRepository.getCheckpoints(db, eventId).then(requireEvent);

const updateCheckpoints = async (db, eventId, checkpoints) => {
  const updated = await eventSettingsRepository.updateCheckpoints(
    db,
    eventId,
    normalizeCheckpoints(checkpoints)
  );
  return requireEvent(updated);
};

const getSettings = (db, eventId) =>
  eventSettingsRepository.getSettings(db, eventId).then(requireEvent);

const updateSettings = async (db, eventId, settings, { canManagePayments = false } = {}) => {
  const existingEvent = requireEvent(await eventSettingsRepository.getEvent(db, eventId));
  const sanitizedSettings = sanitizeSettings(settings, existingEvent.settings || {});
  if (sanitizedSettings.payment_methods !== undefined && !canManagePayments) {
    if (!isDeepStrictEqual(sanitizedSettings.payment_methods, existingEvent.settings?.payment_methods || {})) {
      throw new AppError('No tenes permisos para modificar la configuración de cobros', 403, 'FORBIDDEN');
    }
    delete sanitizedSettings.payment_methods;
  }
  const event = requireEvent(
    await eventSettingsRepository.updateSettings(db, eventId, sanitizedSettings)
  );
  return { existingEvent, event };
};

module.exports = {
  ALLOWED_SETTINGS_KEYS,
  normalizeCheckpoints,
  sanitizeSettings,
  sanitizeIntegrationSettings,
  sanitizePaymentMethods,
  getCheckpoints,
  updateCheckpoints,
  getSettings,
  updateSettings,
};
