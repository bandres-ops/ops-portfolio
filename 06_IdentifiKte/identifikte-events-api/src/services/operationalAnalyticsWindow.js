const safeDate = (value) => { const date = value ? new Date(value) : null; return date && !Number.isNaN(date.getTime()) ? date : null; };
const resolveOperationalWindow = ({ event, now = new Date() }) => {
  const start = safeDate(event?.operations_started_at) || safeDate(event?.start_date) || safeDate(event?.created_at);
  const configuredEnd = safeDate(event?.operations_ended_at) || safeDate(event?.end_date);
  const eventFinished = ['finished', 'completed', 'cancelled', 'archived'].includes(String(event?.status || '').toLowerCase());
  const end = eventFinished && configuredEnd ? configuredEnd : (configuredEnd && configuredEnd < now ? configuredEnd : now);
  if (!start || end <= start) return null;
  return { start, end, status: eventFinished ? 'FINAL' : 'PROVISIONAL', source: event?.operations_started_at ? 'explicit_operational_window' : event?.start_date ? 'event_schedule' : 'safe_fallback' };
};
const clipIntervalToWindow = (interval, window) => { if (!window) return null; const start = new Date(Math.max(new Date(interval[0]).getTime(), window.start.getTime())); const end = new Date(Math.min(new Date(interval[1]).getTime(), window.end.getTime())); return end > start ? [start, end] : null; };
module.exports = { resolveOperationalWindow, clipIntervalToWindow };
