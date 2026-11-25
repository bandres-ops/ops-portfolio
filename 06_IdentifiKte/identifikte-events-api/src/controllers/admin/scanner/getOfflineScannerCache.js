const db = require('../../../config/database');
const getOfflineScannerCache = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const requestedOffset = Number.parseInt(req.query.offset, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const offset = Number.isFinite(requestedOffset) ? Math.max(0, requestedOffset) : 0;
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 1000) : 1000;
    const result = await db.pool.query(
      `SELECT id, qr_code, full_name, ticket_type, checked_in, checked_in_at
       FROM registrations
       WHERE event_id = $1 AND payment_status = 'paid' AND qr_code IS NOT NULL
       ORDER BY id ASC
       LIMIT $2 OFFSET $3`,
      [eventId, limit + 1, offset]
    );
    const hasMore = result.rows.length > limit;
    const records = result.rows.slice(0, limit).map((registration) => ({
      registrationId: registration.id,
      code: registration.qr_code,
      fullName: registration.full_name,
      ticketType:
        typeof registration.ticket_type === 'string'
          ? registration.ticket_type
          : registration.ticket_type?.name || registration.ticket_type?.label || null,
      checkedIn: Boolean(registration.checked_in),
      checkedInAt: registration.checked_in_at,
    }));
    res.json({ success: true, data: { records, nextOffset: hasMore ? offset + records.length : null } });
  } catch (err) {
    next(err);
  }
};
module.exports = { getOfflineScannerCache };
