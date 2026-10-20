const { AppError } = require('../middleware/errorHandler');
const { registrationSource } = require('../services/metricsDefinitions');

const ONLINE_PAYMENT_PROVIDERS = Object.freeze(['mercadopago']);

const parseDate = (value, field) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(`El filtro ${field} no es válido.`, 400, 'INVALID_PAYMENT_FILTER');
  }
  return date.toISOString();
};

const buildOrganizationOnlinePaymentScope = (organizationId, query = {}) => {
  const values = [organizationId, ONLINE_PAYMENT_PROVIDERS];
  const conditions = [
    'r.organization_id = $1',
    'r.deleted_at IS NULL',
    'LOWER(COALESCE(r.payment_provider, \'\')) = ANY($2::text[])',
    "(NULLIF(BTRIM(COALESCE(r.provider_payment_id, '')), '') IS NOT NULL OR NULLIF(BTRIM(COALESCE(r.provider_preference_id, '')), '') IS NOT NULL)",
    `${registrationSource('r', 'e')} = 'provider'`,
    'COALESCE(r.buyer_total, r.ticket_price, 0) > 0',
  ];
  const addFilter = (sql, value) => {
    values.push(value);
    conditions.push(sql.replace('?', `$${values.length}`));
  };

  if (query.eventId) addFilter('e.id = ?', String(query.eventId));
  if (query.event) addFilter('LOWER(e.name) LIKE ?', `%${String(query.event).trim().toLowerCase().slice(0, 100)}%`);
  if (query.status) {
    const status = String(query.status).trim().toLowerCase();
    if (!/^[a-z_]{2,32}$/.test(status)) {
      throw new AppError('El estado de pago no es válido.', 400, 'INVALID_PAYMENT_FILTER');
    }
    const aliases = {
      paid: ['paid', 'approved'],
      rejected: ['failed', 'rejected'],
      cancelled: ['cancelled', 'canceled'],
      charged_back: ['charged_back', 'chargeback'],
    };
    values.push(aliases[status] || [status]);
    conditions.push(`LOWER(r.payment_status) = ANY($${values.length}::text[])`);
  }
  if (query.ticketType) addFilter('LOWER(r.ticket_type) LIKE ?', `%${String(query.ticketType).trim().toLowerCase().slice(0, 100)}%`);

  const from = parseDate(query.from, 'fecha inicial');
  const to = parseDate(query.to, 'fecha final');
  if (from) addFilter('COALESCE(r.paid_at, r.created_at) >= ?::timestamptz', from);
  if (to) addFilter('COALESCE(r.paid_at, r.created_at) <= ?::timestamptz', to);
  if (from && to && new Date(from) > new Date(to)) {
    throw new AppError('El rango de fechas no es válido.', 400, 'INVALID_PAYMENT_FILTER');
  }

  return { values, conditions };
};

module.exports = { ONLINE_PAYMENT_PROVIDERS, buildOrganizationOnlinePaymentScope };
