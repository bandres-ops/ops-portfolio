const db = require('../../../config/database');
const getEventAuditLogs = async (req, res, next) => {
  try {
    const eventId = req.params.eventId;
    const { page = 1, limit = 50, search, action, role, from, to } = req.query;
    const offset = (page - 1) * limit;

    const conditions = ['a.event_id = $1'];
    const params = [eventId];
    let idx = 2;

    if (search) {
      conditions.push(`(
        u.full_name ILIKE $${idx}
        OR u.email ILIKE $${idx}
        OR a.action ILIKE $${idx}
      )`);
      params.push(`%${search}%`);
      idx++;
    }

    if (action) {
      conditions.push(`a.action = $${idx++}`);
      params.push(action);
    }

    if (role) {
      conditions.push(`a.role = $${idx++}`);
      params.push(role);
    }

    if (from) {
      conditions.push(`a.timestamp >= $${idx++}`);
      params.push(from);
    }

    if (to) {
      conditions.push(`a.timestamp <= $${idx++}`);
      params.push(to);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await db.query(
      `SELECT COUNT(*) FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${where}`,
      params
    );

    const result = await db.query(
      `SELECT
         a.id,
         a.user_id,
         a.role,
         a.action,
         a.entity,
         a.entity_id,
         a.timestamp,
      a.details,
      u.full_name AS user_name,
         u.email AS user_email,
         r.full_name AS registration_name,
         r.ticket_type AS registration_ticket_type
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN registrations r ON r.id = a.entity_id AND r.event_id = a.event_id AND a.entity = 'registration'
       ${where}
       ORDER BY a.timestamp DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: result.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count, 10),
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        totalPages: Math.ceil(parseInt(countResult.rows[0].count, 10) / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};
module.exports = { getEventAuditLogs };
