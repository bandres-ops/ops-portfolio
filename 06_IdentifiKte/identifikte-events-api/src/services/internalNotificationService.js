const { AppError } = require('../middleware/errorHandler');

const serialize = (row) => ({
  id: row.id,
  type: row.type,
  eventId: row.event_id,
  incidentId: row.entity_id || null,
  title: row.title,
  body: row.message,
  createdAt: row.created_at,
  readAt: row.read_at,
});

const createIncidentAssignmentNotification = async (client, { organizationId, eventId, incident }) => {
  if (!incident.assigned_staff_id) return null;
  const staff = await client.query(`SELECT id, user_id FROM staff WHERE id = $1 AND organization_id = $2 AND event_id = $3 AND status = 'active' LIMIT 1`, [incident.assigned_staff_id, organizationId, eventId]);
  if (!staff.rows[0]) throw new AppError('El staff asignado ya no está activo en el evento.', 409, 'STAFF_NOT_ELIGIBLE');
  const idempotencyKey = `incident-assignment:${incident.id}:${incident.assigned_staff_id}:${incident.assignment_version}`;
  const result = await client.query(`
    INSERT INTO internal_notifications
      (organization_id, event_id, action_id, recipient_staff_id, recipient_user_id, type, entity_type, entity_id, title, message, idempotency_key)
    VALUES ($1, $2, 'incident-assignment', $3, $4, 'INCIDENT_ASSIGNED', 'incident', $5, $6, $7, $8)
    ON CONFLICT (organization_id, idempotency_key) DO NOTHING
    RETURNING id, type, event_id, entity_id, title, message, created_at, read_at`, [
    organizationId, eventId, incident.assigned_staff_id, staff.rows[0].user_id, incident.id,
    'Nuevo incidente asignado', `${incident.title} · Severidad ${String(incident.severity || '').toLowerCase()}`, idempotencyKey,
  ]);
  return result.rows[0] ? { notification: serialize(result.rows[0]), staffId: incident.assigned_staff_id, userId: staff.rows[0].user_id } : null;
};

const listForUser = async ({ client, organizationId, userId, unreadOnly = false, limit = 50, cursor = null }) => {
  const staff = await client.query(`SELECT id FROM staff WHERE organization_id = $1 AND user_id = $2 AND status = 'active' ORDER BY created_at DESC LIMIT 1`, [organizationId, userId]);
  if (!staff.rows[0]) throw new AppError('Solo el staff puede consultar estas notificaciones.', 403, 'FORBIDDEN');
  const params = [organizationId, staff.rows[0].id];
  const conditions = ['n.organization_id = $1', 'n.recipient_staff_id = $2'];
  if (unreadOnly) conditions.push('n.read_at IS NULL');
  if (cursor) { params.push(cursor); conditions.push(`n.created_at < $${params.length}`); }
  const pageSize = Math.min(Math.max(Number(limit) || 50, 1), 100);
  params.push(pageSize);
  const result = await client.query(`SELECT n.id, n.type, n.event_id, n.entity_id, n.title, n.message, n.created_at, n.read_at FROM internal_notifications n WHERE ${conditions.join(' AND ')} ORDER BY n.created_at DESC LIMIT $${params.length}`, params);
  return { items: result.rows.map(serialize), unread: result.rows.filter((row) => !row.read_at).length, nextCursor: result.rows.length === pageSize ? result.rows.at(-1)?.created_at : null };
};

const markReadForUser = async ({ client, organizationId, userId, notificationId }) => {
  const result = await client.query(`
    UPDATE internal_notifications n SET read_at = COALESCE(n.read_at, NOW())
      FROM staff s
     WHERE n.id = $1 AND n.organization_id = $2 AND n.recipient_staff_id = s.id AND s.user_id = $3 AND s.organization_id = $2
    RETURNING n.id, n.type, n.event_id, n.entity_id, n.title, n.message, n.created_at, n.read_at`, [notificationId, organizationId, userId]);
  if (!result.rows[0]) throw new AppError('Notificación no encontrada.', 404, 'NOT_FOUND');
  return serialize(result.rows[0]);
};

module.exports = { serialize, createIncidentAssignmentNotification, listForUser, markReadForUser };
