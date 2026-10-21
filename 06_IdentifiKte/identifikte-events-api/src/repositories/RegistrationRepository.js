const BaseRepository = require('./BaseRepository');
const { paidRegistration, soldTicket } = require('../services/metricsDefinitions');

class RegistrationRepository extends BaseRepository {
  async findRegistrationsWithFilters(eventId, filters = {}, pagination = {}, _isStaffScope = false) {
    const { status, search, sortColumn } = filters;
    const { safeLimit = 50, offset = 0 } = pagination;

    let conditions = [`r.event_id = $1`, 'r.deleted_at IS NULL'];
    let params = [eventId];
    let idx = 2;

    if (status) {
      if (status === 'manual_approved') {
        conditions.push(`r.approved_by IS NOT NULL`);
      } else if (status === 'incident') {
        conditions.push(`r.payment_status IN ('failed', 'refunded', 'cancelled', 'canceled', 'chargeback', 'charged_back')`);
      } else {
        conditions.push(`r.payment_status = $${idx++}`);
        params.push(status);
      }
    }

    if (search) {
      const searchableColumns = [
        'r.full_name',
        'r.email',
        'r.phone',
        'r.ticket_type',
        'r.qr_code',
      ];

      conditions.push(`(${searchableColumns.map((column) => `${column} ILIKE $${idx}`).join(' OR ')})`);
      params.push(`%${search}%`);
      idx++;
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await this.query(`SELECT COUNT(*) FROM registrations r ${where}`, params);
    const totalCount = parseInt(countResult.rows[0].count, 10);

    const selectColumns = `r.id, r.event_id, r.full_name, r.email, r.phone, r.ticket_type, r.ticket_price,
      r.payment_status, r.checked_in, r.checked_in_at, r.paid_at, r.created_at, r.updated_at,
      r.approved_by, r.approved_at, r.payment_id, r.payment_provider, r.registration_source,
      r.manual_reason, r.notes, r.additional_data,
      COALESCE(
        r.additional_data->>'document_number',
        r.additional_data->>'dni',
        r.additional_data->>'documento',
        r.additional_data->>'document'
      ) AS document_number,
      u.full_name AS approved_by_name, u.email AS approved_by_email, r.qr_code AS "qrCodeValue"`;

    const result = await this.query(
      `SELECT ${selectColumns}
       FROM registrations r
       LEFT JOIN users u ON r.approved_by = u.id
       ${where}
       ORDER BY r.${sortColumn} DESC
       LIMIT $${idx++} OFFSET $${idx}`,
      [...params, safeLimit, offset]
    );

    return {
      total: totalCount,
      registrations: result.rows,
    };
  }

  async getEventRegistrationStats(eventId) {
    const statsResult = await this.query(
      `SELECT
        e.id AS event_id,
        e.name AS event_name,
        e.status AS event_status,
        COALESCE(r.total, 0)::int AS total,
        COALESCE(r.paid, 0)::int AS paid,
        COALESCE(r.sold, 0)::int AS sold,
        COALESCE(r.pending, 0)::int AS pending,
        COALESCE(r.failed, 0)::int AS failed,
        COALESCE(r.refunded, 0)::int AS refunded,
        COALESCE(r.cancelled, 0)::int AS cancelled,
        COALESCE(r.chargeback, 0)::int AS chargeback,
        COALESCE(r.manual_approved, 0)::int AS manual_approved,
        COALESCE(r.checked_in, 0)::int AS checked_in,
        COALESCE(r.pending_checkin, 0)::int AS pending_checkin
       FROM events e
       LEFT JOIN (
         SELECT event_id,
           COUNT(id) AS total,
           COUNT(id) FILTER (WHERE ${paidRegistration()}) AS paid,
           COUNT(id) FILTER (WHERE ${soldTicket()}) AS sold,
           COUNT(id) FILTER (WHERE payment_status = 'pending') AS pending,
           COUNT(id) FILTER (WHERE payment_status = 'failed') AS failed,
           COUNT(id) FILTER (WHERE payment_status = 'refunded') AS refunded,
           COUNT(id) FILTER (WHERE payment_status IN ('cancelled', 'canceled')) AS cancelled,
           COUNT(id) FILTER (WHERE payment_status IN ('chargeback', 'charged_back')) AS chargeback,
           COUNT(id) FILTER (WHERE approved_by IS NOT NULL) AS manual_approved,
           COUNT(id) FILTER (WHERE ${paidRegistration()} AND checked_in = true) AS checked_in,
           COUNT(id) FILTER (WHERE ${paidRegistration()} AND checked_in = false) AS pending_checkin
         FROM registrations r
         WHERE event_id = $1 AND deleted_at IS NULL
         GROUP BY event_id
       ) r ON r.event_id = e.id
       WHERE e.id = $1`,
      [eventId]
    );

    return statsResult.rows[0];
  }
}

module.exports = new RegistrationRepository();
