const { AppError } = require('../middleware/errorHandler');

const FINAL_EVENT_STATUSES = new Set(['finished', 'completed', 'cancelled']);

const isEventEnded = (event, now = new Date()) => {
  const status = String(event?.status || '').toLowerCase();
  if (FINAL_EVENT_STATUSES.has(status)) return true;
  const endDate = event?.end_date ?? event?.endDate;
  if (status !== 'active' || !endDate) return false;
  const end = new Date(endDate);
  return !Number.isNaN(end.getTime()) && end.getTime() <= now.getTime();
};

const assertEventRegistrationsOpen = (event, now = new Date()) => {
  if (isEventEnded(event, now)) {
    throw new AppError('Este evento ya finalizo', 410, 'EVENT_FINISHED');
  }
};

module.exports = { FINAL_EVENT_STATUSES, isEventEnded, assertEventRegistrationsOpen };
