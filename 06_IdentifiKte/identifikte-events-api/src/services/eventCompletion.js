const FINAL_EVENT_STATUSES = new Set(['finished', 'completed']);

const isEventEnded = (event, now = new Date()) => {
  const status = String(event?.status || '').toLowerCase();
  if (FINAL_EVENT_STATUSES.has(status)) return true;
  if (status !== 'active' || !event?.end_date) return false;
  const end = new Date(event.end_date);
  return !Number.isNaN(end.getTime()) && end.getTime() <= now.getTime();
};

module.exports = { FINAL_EVENT_STATUSES, isEventEnded };
