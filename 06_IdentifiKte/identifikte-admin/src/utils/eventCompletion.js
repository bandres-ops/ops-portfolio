const FINAL_EVENT_STATUSES = new Set(['finished', 'completed']);

export const isEventEnded = (event, now = new Date()) => {
  const status = String(event?.status || '').toLowerCase();
  if (FINAL_EVENT_STATUSES.has(status)) return true;
  if (status !== 'active') return false;
  const endDate = event?.endDate ?? event?.end_date;
  if (!endDate) return false;
  const end = new Date(endDate);
  return !Number.isNaN(end.getTime()) && end.getTime() <= now.getTime();
};
