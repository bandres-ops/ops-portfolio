// Accept only lifecycle events from this exact embedded form. Never return answers.
export function readTallyEvent(event, frameWindow, formId) {
  if (!frameWindow || event.origin !== 'https://tally.so' || event.source !== frameWindow) return null;
  let data;
  try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return null; }
  if (!data || data.payload?.formId !== formId) return null;
  if (data.event === 'Tally.FormLoaded') return 'loaded';
  if (data.event === 'Tally.FormSubmitted' && typeof data.payload.id === 'string' && data.payload.id.length > 0) return 'submitted';
  return null;
}
