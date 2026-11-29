const { AppError } = require('../../middleware/errorHandler');
const CURRENCIES = ['ARS', 'USD', 'EUR', 'MXN', 'CLP', 'COP'];
const toMinor = (value, currency) => {
  const text = String(value).trim();
  const digits = ['CLP', 'COP'].includes(currency) ? 0 : 2;
  const match = /^(\d{1,14})(?:\.(\d{1,2}))?$/.exec(text);
  if (!CURRENCIES.includes(currency) || !match || (digits === 0 && /[1-9]/.test(match[2] || ''))) {
    throw new AppError('Ingresá un importe válido para la moneda seleccionada.', 400, 'COMMISSION_AMOUNT_INVALID');
  }
  const minor = BigInt(match[1]) * 100n + BigInt((match[2] || '').padEnd(2, '0'));
  if (minor <= 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new AppError('El importe debe ser positivo y estar dentro del límite permitido.', 400, 'COMMISSION_AMOUNT_INVALID');
  }
  return minor;
};
const amountFor = (minor) => {
  const value = BigInt(minor);
  return value > BigInt(Number.MAX_SAFE_INTEGER) || value < 0n ? null : Number(value) / 100;
};
module.exports = { toMinor, amountFor, CURRENCIES };
