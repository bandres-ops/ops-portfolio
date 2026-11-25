const db = require('../../../config/database');
const insertSuperadminEvent = async ({
  req,
  adminId,
  name,
  description,
  slug,
  dates,
  location,
  settings,
  status,
  registration_mode,
}) => {
  const result = await db.query(
    `INSERT INTO events (superadmin_id, admin_id, name, description, slug, start_date, end_date, location, settings, status, organization_id, registration_mode)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
    [
      req.user.id,
      adminId,
      name,
      description,
      slug,
      dates.startDate,
      dates.endDate,
      JSON.stringify(location || {}),
      JSON.stringify(settings || {}),
      status,
      req.user.organizationId,
      registration_mode || 'custom',
    ]
  );
  return { result };
};
module.exports = { insertSuperadminEvent };
