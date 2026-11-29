const { AppError } = require('../../middleware/errorHandler');
const queries = require('./eventReadinessQueries');
const getEvent = async (client, organizationId, eventId) => {
  const { rows } = await client.query(`SELECT id,name,status,start_date,registration_mode,registration_form_schema
    FROM events WHERE id=$2 AND organization_id=$1 AND deleted_at IS NULL`, [organizationId, eventId]);
  if (!rows[0]) throw new AppError('Evento no encontrado en esta organización.', 404, 'EVENT_NOT_FOUND');
  return rows[0];
};
const loadCounters = async (client, organizationId, eventId) => {
  const result = {};
  for (const name of ['payments', 'emails', 'otherEmails', 'cards', 'staff']) {
    const { rows } = await client.query(queries[name], [organizationId, eventId]);
    result[name] = name === 'staff' ? rows : rows[0];
  }
  return result;
};
const registrationBatch = async (client, organizationId, eventId, after, limit) =>
  (await client.query(queries.registrations, [organizationId, eventId, after, limit])).rows;
module.exports = { getEvent, loadCounters, registrationBatch };
