const { AppError } = require('../middleware/errorHandler');

const MAX_DELAY_SECONDS = 30 * 24 * 60 * 60;
const MAX_DELAY_STEPS = 10;
const MAX_PLAN_STEPS = 25;
const DELAY_UNITS = Object.freeze({ MINUTES: 60, HOURS: 60 * 60, DAYS: 24 * 60 * 60 });
const DELAY_MODES = Object.freeze({ RELATIVE: 'RELATIVE', EVENT_TIME_OFFSET: 'EVENT_TIME_OFFSET' });
const EVENT_TIME_REFERENCES = Object.freeze(['EVENT_START']);
const listDelayCapabilities = () => ({ modes: Object.values(DELAY_MODES), units: Object.keys(DELAY_UNITS), references: EVENT_TIME_REFERENCES, maxDelaySeconds: MAX_DELAY_SECONDS, maxDelaySteps: MAX_DELAY_STEPS, maxPlanSteps: MAX_PLAN_STEPS });

const assertInteger = (value, message, code = 'INVALID_DELAY') => {
  if (!Number.isInteger(value)) throw new AppError(message, 400, code);
};

const validateDelay = (delay, index = 0) => {
  if (!delay || typeof delay !== 'object' || Array.isArray(delay)) throw new AppError(`La espera ${index + 1} no es válida`, 400, 'INVALID_DELAY');
  const mode = delay.mode;
  if (mode === DELAY_MODES.RELATIVE) {
    if (Object.keys(delay).some((key) => !['mode', 'amount', 'unit'].includes(key))) throw new AppError('La espera contiene campos no permitidos', 400, 'INVALID_DELAY');
    assertInteger(delay.amount, 'La duración de la espera debe ser un entero positivo');
    if (delay.amount <= 0 || !DELAY_UNITS[delay.unit]) throw new AppError('La duración o unidad de la espera no es válida', 400, 'INVALID_DELAY');
    const durationSeconds = delay.amount * DELAY_UNITS[delay.unit];
    if (!Number.isSafeInteger(durationSeconds) || durationSeconds > MAX_DELAY_SECONDS) throw new AppError('La espera supera el máximo permitido de 30 días', 400, 'DELAY_LIMIT_EXCEEDED');
    return { mode, durationSeconds, amount: delay.amount, unit: delay.unit };
  }
  if (mode === DELAY_MODES.EVENT_TIME_OFFSET) {
    if (Object.keys(delay).some((key) => !['mode', 'reference', 'offsetSeconds'].includes(key))) throw new AppError('La espera contiene campos no permitidos', 400, 'INVALID_DELAY');
    if (!EVENT_TIME_REFERENCES.includes(delay.reference)) throw new AppError('La referencia temporal no es válida', 400, 'INVALID_DELAY_REFERENCE');
    assertInteger(delay.offsetSeconds, 'El offset temporal debe ser un entero');
    if (Math.abs(delay.offsetSeconds) > MAX_DELAY_SECONDS) throw new AppError('El offset temporal supera el máximo permitido de 30 días', 400, 'DELAY_LIMIT_EXCEEDED');
    return { mode, reference: delay.reference, offsetSeconds: delay.offsetSeconds };
  }
  throw new AppError('El modo de espera no está permitido', 400, 'INVALID_DELAY_MODE');
};

const resumeAtForDelay = ({ delay, now = new Date(), eventStart }) => {
  if (delay.mode === DELAY_MODES.RELATIVE) return new Date(now.getTime() + delay.durationSeconds * 1000);
  if (!eventStart) throw new AppError('El evento no tiene una fecha de inicio válida para esta espera', 409, 'EVENT_TIME_REFERENCE_MISSING');
  const target = new Date(new Date(eventStart).getTime() + delay.offsetSeconds * 1000);
  if (Number.isNaN(target.getTime())) throw new AppError('La fecha de inicio del evento no es válida', 409, 'EVENT_TIME_REFERENCE_INVALID');
  return target;
};

module.exports = { MAX_DELAY_SECONDS, MAX_DELAY_STEPS, MAX_PLAN_STEPS, DELAY_UNITS, DELAY_MODES, EVENT_TIME_REFERENCES, validateDelay, resumeAtForDelay, listDelayCapabilities };
