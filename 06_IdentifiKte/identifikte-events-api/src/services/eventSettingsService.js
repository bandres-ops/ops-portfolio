const eventSettingsRepository = require('../repositories/EventSettingsRepository');
const { AppError } = require('../middleware/errorHandler');
const { validateBrandThemeInput } = require('../utils/brandTheme');

const ALLOWED_SETTINGS_KEYS = [
  'capacity',
  'qr_secret',
  'email_sender',
  'coverUrl',
  'payment_methods',
  'allow_offline_payments',
  'logo_url',
  'whatsapp_enabled',
  'branding',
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

const sanitizeSettings = (settings = {}) => Object.fromEntries(
  ALLOWED_SETTINGS_KEYS
    .filter((key) => settings[key] !== undefined)
    .map((key) => [key, key === 'branding' ? { ...(settings[key] || {}), ...(settings[key]?.theme !== undefined ? { theme: validateBrandThemeInput(settings[key].theme) } : {}) } : settings[key]])
);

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

const updateSettings = async (db, eventId, settings) => {
  const existingEvent = requireEvent(await eventSettingsRepository.getEvent(db, eventId));
  const event = requireEvent(
    await eventSettingsRepository.updateSettings(db, eventId, sanitizeSettings(settings))
  );
  return { existingEvent, event };
};

module.exports = {
  ALLOWED_SETTINGS_KEYS,
  normalizeCheckpoints,
  sanitizeSettings,
  getCheckpoints,
  updateCheckpoints,
  getSettings,
  updateSettings,
};
