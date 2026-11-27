// Spreadsheet readers interpret these prefixes even after leading whitespace.
// Keep numeric cells numeric; only neutralize untrusted text values.
const safeSpreadsheetText = (value) => {
  if (value === null || value === undefined || typeof value === 'number') return value;
  const text = String(value);
  const formula = ['=', '+', '-', '@'].includes(text.trimStart()[0]);
  return formula || text.charCodeAt(0) < 32 ? `'${text}` : text;
};

module.exports = { safeSpreadsheetText };
