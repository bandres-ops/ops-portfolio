// Private integration credentials are consumed by provider-specific services,
// never by response DTOs. Legacy credentials remain in event.settings for now.
const getMercadoPagoAccessToken = (settings = {}) => {
  const mercadoPago = settings.payment_methods?.mercado_pago;
  if (mercadoPago?.enabled !== true) return null;
  const token = typeof mercadoPago.access_token === 'string' ? mercadoPago.access_token.trim() : '';
  return token || null;
};

module.exports = { getMercadoPagoAccessToken };
