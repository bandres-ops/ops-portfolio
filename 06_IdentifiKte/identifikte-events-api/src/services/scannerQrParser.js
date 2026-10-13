const normalizeScannerCode = (value) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  const wrapper = 'identifikte:';
  return trimmed.toLowerCase().startsWith(wrapper)
    ? trimmed.slice(wrapper.length).trim()
    : trimmed;
};

const classifyScannerCode = (value) => {
  if (value.startsWith('idk:p1:')) {
    const match = /^idk:p1:([0-9a-f]{64})$/.exec(value);
    return match
      ? { type: 'participant', token: match[1] }
      : { type: 'participant', malformed: true };
  }
  if (value.startsWith('idk:v1:') || value.startsWith('idk:v2:')) {
    return { type: 'registration' };
  }
  return { type: 'unknown' };
};

module.exports = { normalizeScannerCode, classifyScannerCode };
