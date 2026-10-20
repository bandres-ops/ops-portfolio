const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const parseDate = (value, field) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new AppError(`El filtro ${field} no es válido.`, 400, 'INVALID_PAYMENT_FILTER');
  return date.toISOString();
};

const listOrganizationPayments = async (req, res, next) => {
  try {
    const organizationId = req.user?.organizationId;
    if (!organizationId) throw new AppError('No se pudo determinar la organización.', 403, 'ORGANIZATION_REQUIRED');
    const page = Number.parseInt(req.query.page, 10) || 1;
    const limit = Number.parseInt(req.query.limit, 10) || 25;
    if (page < 1 || page > 10000 || limit < 1 || limit > 100) throw new AppError('La paginación no es válida.', 400, 'INVALID_PAYMENT_FILTER');

    const filters = [organizationId];
    const conditions = ['r.organization_id = $1', 'r.deleted_at IS NULL'];
    const addFilter = (sql, value) => {
      filters.push(value);
      conditions.push(sql.replace('?', `$${filters.length}`));
    };
    if (req.query.eventId) addFilter('e.id = ?', String(req.query.eventId));
    if (req.query.event) addFilter('LOWER(e.name) LIKE ?', `%${String(req.query.event).trim().toLowerCase().slice(0, 100)}%`);
    if (req.query.status) {
      const status = String(req.query.status).trim().toLowerCase();
      if (!/^[a-z_]{2,32}$/.test(status)) throw new AppError('El estado de pago no es válido.', 400, 'INVALID_PAYMENT_FILTER');
      const aliases = {
        rejected: ['failed', 'rejected'],
        cancelled: ['cancelled', 'canceled'],
        charged_back: ['charged_back', 'chargeback'],
      };
      const statuses = aliases[status] || [status];
      filters.push(statuses);
      conditions.push(`LOWER(r.payment_status) = ANY($${filters.length}::text[])`);
    }
    if (req.query.ticketType) addFilter('LOWER(r.ticket_type) LIKE ?', `%${String(req.query.ticketType).trim().toLowerCase().slice(0, 100)}%`);
    const from = parseDate(req.query.from, 'fecha inicial');
    const to = parseDate(req.query.to, 'fecha final');
    if (from) addFilter('COALESCE(r.paid_at, r.created_at) >= ?::timestamptz', from);
    if (to) addFilter('COALESCE(r.paid_at, r.created_at) <= ?::timestamptz', to);
    if (from && to && new Date(from) > new Date(to)) throw new AppError('El rango de fechas no es válido.', 400, 'INVALID_PAYMENT_FILTER');

    const offset = (page - 1) * limit;
    filters.push(limit, offset);
    const queryPayments = (includeReconciliation) => db.query(
      `SELECT r.id AS registration_id, r.event_id, e.name AS event_name,
              r.ticket_type, r.currency, r.ticket_price, r.buyer_total,
              r.identifikte_fee_amount, r.processor_fee, r.payment_status,
              r.payment_provider, r.provider_payment_id, r.provider_preference_id,
              r.money_release_date, r.paid_at, r.created_at,
              ${includeReconciliation ? `rec.status AS reconciliation_status, rec.attempts AS reconciliation_attempts,
              snap.checked_at AS provider_checked_at, snap.provider_status AS verified_provider_status,
              snap.money_release_date AS verified_money_release_date, snap.processor_fee AS verified_processor_fee,
              snap.net_received_amount AS verified_net_received_amount, snap.discrepancies AS reconciliation_discrepancies,` : `NULL::text AS reconciliation_status, NULL::int AS reconciliation_attempts,
              NULL::timestamptz AS provider_checked_at, NULL::text AS verified_provider_status,
              NULL::timestamptz AS verified_money_release_date, NULL::numeric AS verified_processor_fee,
              NULL::numeric AS verified_net_received_amount, NULL::text[] AS reconciliation_discrepancies,`}
              COUNT(*) OVER()::int AS total_count
       FROM registrations_base r
       INNER JOIN events e ON e.id = r.event_id
       ${includeReconciliation ? `LEFT JOIN payment_reconciliation_state rec ON rec.registration_id = r.id AND rec.organization_id = r.organization_id
       LEFT JOIN LATERAL (
         SELECT provider_status,checked_at,money_release_date,processor_fee,net_received_amount,discrepancies
           FROM payment_provider_snapshots ps
          WHERE ps.registration_id=r.id AND ps.organization_id=r.organization_id
          ORDER BY ps.checked_at DESC LIMIT 1
       ) snap ON TRUE` : ''}
       WHERE ${conditions.join(' AND ')}
       ORDER BY COALESCE(r.paid_at, r.created_at) DESC, r.id DESC
       LIMIT $${filters.length - 1} OFFSET $${filters.length}`,
      filters,
    );
    let reconciliationAvailable = true;
    let result;
    try {
      result = await queryPayments(true);
    } catch (error) {
      const optionalReconciliationTableMissing = error?.code === '42P01'
        && /payment_reconciliation_state|payment_provider_snapshots/.test(error.message || '');
      if (!optionalReconciliationTableMissing) throw error;
      reconciliationAvailable = false;
      result = await queryPayments(false);
    }
    const total = result.rows[0]?.total_count || 0;
    const rows = result.rows.map((payment) => {
      const safePayment = { ...payment };
      delete safePayment.total_count;
      return {
        ...safePayment,
        availabilityStatus: payment.verified_money_release_date || payment.money_release_date ? 'release_date_reported_not_release_confirmation' : 'unknown',
        confirmedProcessorFee: payment.processor_fee,
        financialVerification: Array.isArray(payment.reconciliation_discrepancies) && payment.reconciliation_discrepancies.length > 0 || payment.reconciliation_status === 'discrepancy' ? 'discrepancy' : payment.provider_checked_at ? 'verified' : payment.reconciliation_status === 'processing' || payment.reconciliation_status === 'queued' || payment.reconciliation_status === 'retry' ? 'pending' : 'not_checked',
      };
    });
    res.json({ success: true, data: { payments: rows, page, limit, total, pages: Math.ceil(total / limit), reconciliationAvailable } });
  } catch (error) {
    next(error);
  }
};

module.exports = { listOrganizationPayments };
