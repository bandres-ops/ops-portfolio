const { AppError } = require('../../middleware/errorHandler');
const { MERCADOPAGO_ACCESS_TOKEN } = require('../../config/appConfig');

const fetchMpEntity = async (path) => {
  const response = await fetch(`https://api.mercadopago.com${path}`, {
    headers: { Authorization: `Bearer ${MERCADOPAGO_ACCESS_TOKEN?.trim()}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new AppError('Error al consultar Mercado Pago.', 502, 'SAAS_PROVIDER_UNAVAILABLE');
  return response.json();
};

module.exports = { fetchMpEntity };
