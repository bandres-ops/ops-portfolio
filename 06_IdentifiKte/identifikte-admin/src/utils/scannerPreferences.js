const keyFor = (eventId) => `identifikte:scanner-preferences:${eventId}`;

export const getScannerPreferences = (eventId) => {
  if (!eventId || typeof window === 'undefined') return { facingMode: 'environment' };
  try {
    const saved = JSON.parse(window.localStorage.getItem(keyFor(eventId)) || '{}');
    return { facingMode: saved.facingMode === 'user' ? 'user' : 'environment' };
  } catch {
    return { facingMode: 'environment' };
  }
};

export const saveScannerPreferences = (eventId, preferences) => {
  if (!eventId || typeof window === 'undefined') return;
  window.localStorage.setItem(keyFor(eventId), JSON.stringify({
    facingMode: preferences?.facingMode === 'user' ? 'user' : 'environment',
  }));
};
