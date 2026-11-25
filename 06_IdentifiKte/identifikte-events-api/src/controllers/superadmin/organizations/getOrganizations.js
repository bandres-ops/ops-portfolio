const db = require('../../../config/database');
const getOrganizations = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page ?? '1', 10) || 1;
    const limit = parseInt(req.query.limit ?? '20', 10) || 20;
    const { search } = req.query;
    const offset = (page - 1) * limit;

    const conditions = ['o.deleted_at IS NULL', `o.name != 'Default Organization'`];
    const params = [];
    let idx = 1;

    if (search) {
      conditions.push(`o.name ILIKE $${idx++}`);
      params.push(`%${search}%`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query(`SELECT COUNT(*) FROM organizations o ${where}`, params);

    const result = await db.query(
      `SELECT o.*,
        GREATEST(
          o.updated_at,
          COALESCE((SELECT MAX(a.timestamp) FROM audit_logs a WHERE a.organization_id = o.id), o.updated_at),
          COALESCE((SELECT MAX(e.updated_at) FROM events e WHERE e.organization_id = o.id), o.updated_at),
          COALESCE((SELECT MAX(r.updated_at) FROM registrations r INNER JOIN events e ON e.id = r.event_id WHERE e.organization_id = o.id), o.updated_at),
          COALESCE((SELECT MAX(el.created_at) FROM email_logs el WHERE el.organization_id = o.id), o.updated_at),
          COALESCE((SELECT MAX(pay.created_at) FROM payments pay WHERE pay.organization_id = o.id), o.updated_at)
        ) AS last_activity_at
       FROM organizations o
       ${where}
       ORDER BY o.name ASC
       LIMIT $${idx++} OFFSET $${idx++}`,
      [...params, limit, offset]
    );

    const total = parseInt(countResult.rows[0].count, 10);

    res.json({
      success: true,
      data: {
        organizations: result.rows,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { getOrganizations };
