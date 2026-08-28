const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { calculateRoute } = require('./routeRoutingService');

const STATUSES = Object.freeze(['DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED']);
const TRANSITIONS = Object.freeze({ DRAFT: ['ACTIVE', 'CANCELLED'], ACTIVE: ['COMPLETED', 'CANCELLED'], COMPLETED: [], CANCELLED: [] });
const STRUCTURAL_FIELDS = ['checkpointIds', 'geometry'];
const MAX_POINTS = 2000;

const text = (value, max, required = false) => {
  const valueText = String(value ?? '').trim();
  if (required && !valueText) throw new AppError('El nombre de la ruta es obligatorio.', 400, 'VALIDATION_ERROR');
  if (valueText.length > max) throw new AppError('El texto de la ruta supera el límite permitido.', 400, 'VALIDATION_ERROR');
  return valueText || null;
};

const normalizeGeometry = (geometry) => {
  if (geometry == null || geometry === '') return null;
  const value = typeof geometry === 'string' ? (() => { try { return JSON.parse(geometry); } catch { return null; } })() : geometry;
  if (!value || value.type !== 'LineString' || !Array.isArray(value.coordinates) || value.coordinates.length < 2 || value.coordinates.length > MAX_POINTS) {
    throw new AppError(`El trazado debe ser un LineString de 2 a ${MAX_POINTS} puntos.`, 400, 'INVALID_ROUTE_GEOMETRY');
  }
  const coordinates = value.coordinates.map((point) => {
    if (!Array.isArray(point) || point.length < 2) throw new AppError('Cada punto del trazado debe tener longitud y latitud.', 400, 'INVALID_ROUTE_GEOMETRY');
    const [lng, lat] = [Number(point[0]), Number(point[1])];
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || lng < -180 || lng > 180 || lat < -90 || lat > 90) throw new AppError('El trazado contiene coordenadas inválidas.', 400, 'INVALID_ROUTE_GEOMETRY');
    return [lng, lat];
  });
  return { type: 'LineString', coordinates };
};

const normalizeCheckpointIds = (ids) => {
  if (!Array.isArray(ids) || ids.length < 2) throw new AppError('Una ruta necesita al menos dos checkpoints.', 400, 'ROUTE_MIN_CHECKPOINTS');
  const normalized = ids.map((id) => String(id || '').trim());
  if (normalized.some((id) => !id) || new Set(normalized).size !== normalized.length) throw new AppError('Los checkpoints de la ruta no pueden repetirse.', 400, 'INVALID_ROUTE_CHECKPOINTS');
  return normalized;
};

const eventAndCheckpoints = async (client, organizationId, eventId, ids) => {
  const event = (await client.query('SELECT id, name FROM events_base WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL LIMIT 1', [eventId, organizationId])).rows[0];
  if (!event) throw new AppError('Evento no encontrado.', 404, 'NOT_FOUND');
  const settings = (await client.query("SELECT COALESCE(settings->'checkpoints', '[]'::jsonb) AS checkpoints FROM events_base WHERE id = $1 AND organization_id = $2", [eventId, organizationId])).rows[0]?.checkpoints || [];
  const byId = new Map(settings.filter((item) => item && item.active !== false).map((item) => [String(item.id), item]));
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length) throw new AppError('Todos los checkpoints deben pertenecer al evento y estar activos.', 400, 'CHECKPOINT_NOT_ELIGIBLE');
  return { event, checkpoints: ids.map((id) => byId.get(id)) };
};

const selectRoute = `SELECT r.*, COALESCE(jsonb_agg(jsonb_build_object('checkpointId', rc.checkpoint_id, 'sequence', rc.sequence) ORDER BY rc.sequence) FILTER (WHERE rc.route_id IS NOT NULL), '[]'::jsonb) AS checkpoint_items FROM routes r LEFT JOIN route_checkpoints rc ON rc.route_id = r.id`;
const getRow = async (client, org, eventId, id, lock = false) => {
  if (lock) await client.query('SELECT id FROM routes WHERE id = $1 AND organization_id = $2 AND event_id = $3 FOR UPDATE', [id, org, eventId]);
  return (await client.query(`${selectRoute} WHERE r.id = $1 AND r.organization_id = $2 AND r.event_id = $3 GROUP BY r.id`, [id, org, eventId])).rows[0] || null;
};
const writeEvent = async (client, { org, eventId, routeId, type, actorId, metadata = {} }) => client.query(`INSERT INTO operational_events (organization_id,event_id,type,source_entity_id,occurrence_key,occurred_at,metadata) VALUES ($1,$2,$3,$4,$5,NOW(),$6::jsonb) ON CONFLICT (organization_id,occurrence_key) DO NOTHING`, [org, eventId, type, routeId, `route:${routeId}:${type}`, JSON.stringify({ routeId, ...metadata, actorId })]);

const serialize = (row) => {
  const items = Array.isArray(row.checkpoint_items) ? row.checkpoint_items : [];
  return { ...row, checkpoint_items: items, geometry: row.geometry || null, progress: { visited: 0, total: items.length, contiguous: 0, percentage: 0, lastCheckpoint: null } };
};
const addProgress = async (client, org, eventId, route) => {
  const items = Array.isArray(route.checkpoint_items) ? route.checkpoint_items : [];
  if (!items.length) return serialize(route);
  const ids = items.map((item) => item.checkpointId);
  const visits = (await client.query(`SELECT checkpoint_id, MIN(entered_at) AS reached_at FROM checkpoint_visits WHERE organization_id=$1 AND event_id=$2 AND checkpoint_id = ANY($3::text[]) GROUP BY checkpoint_id`, [org, eventId, ids])).rows;
  const reached = new Map(visits.map((item) => [String(item.checkpoint_id), item]));
  let contiguous = 0;
  for (const item of items) { if (!reached.has(String(item.checkpointId))) break; contiguous += 1; }
  return { ...serialize(route), progress: { visited: reached.size, total: items.length, contiguous, percentage: Math.round((contiguous / items.length) * 100), lastCheckpoint: contiguous ? { ...items[contiguous - 1], reachedAt: reached.get(String(items[contiguous - 1].checkpointId)).reached_at } : null } };
};

const assignmentData = async (client, organizationId, eventId, routeId) => { const result = await client.query('SELECT rsa.staff_id AS id, s.full_name AS "displayName", s.status FROM route_staff_assignments rsa JOIN staff s ON s.id = rsa.staff_id AND s.organization_id = rsa.organization_id WHERE rsa.organization_id = $1 AND rsa.event_id = $2 AND rsa.route_id = $3 ORDER BY rsa.assigned_at ASC', [organizationId, eventId, routeId]); return { assignedStaff: result.rows.map((row) => ({ id: row.id, displayName: row.displayName, active: row.status === 'active' })), assignedStaffCount: result.rowCount }; };

const listRoutes = ({ organizationId, eventId }) => db.withTenantTransaction(organizationId, async (client) => { const rows = (await client.query(`${selectRoute} WHERE r.organization_id = $1 AND r.event_id = $2 GROUP BY r.id ORDER BY r.created_at ASC`, [organizationId, eventId])).rows; const counts = await client.query('SELECT route_id, COUNT(*)::int AS count FROM route_staff_assignments WHERE organization_id = $1 AND event_id = $2 GROUP BY route_id', [organizationId, eventId]); const byRoute = new Map(counts.rows.map((item) => [item.route_id, item.count])); return { items: await Promise.all(rows.map(async (row) => ({ ...(await addProgress(client, organizationId, eventId, row)), assignedStaffCount: byRoute.get(row.id) || 0 }))) }; });
const getRoute = ({ organizationId, eventId, routeId }) => db.withTenantTransaction(organizationId, async (client) => { const row = await getRow(client, organizationId, eventId, routeId); if (!row) throw new AppError('Ruta no encontrada.', 404, 'NOT_FOUND'); return { route: { ...(await addProgress(client, organizationId, eventId, row)), ...(await assignmentData(client, organizationId, eventId, routeId)) } }; });

const checkpointPoints = (checkpoints) => checkpoints.map((checkpoint) => ({ longitude: checkpoint.lng, latitude: checkpoint.lat }));
const createRoute = ({ organizationId, eventId, actorId, input }) => db.withTenantTransaction(organizationId, async (client) => { const checkpointIds = normalizeCheckpointIds(input.checkpointIds); const { checkpoints } = await eventAndCheckpoints(client, organizationId, eventId, checkpointIds); const routed = await calculateRoute({ points: checkpointPoints(checkpoints), profile: input.profile }); const inserted = (await client.query('INSERT INTO routes (organization_id,event_id,name,description,geometry,created_by) VALUES ($1,$2,$3,$4,$5::jsonb,$6) RETURNING id', [organizationId, eventId, text(input.name, 120, true), text(input.description, 2000), JSON.stringify(routed.geometry), actorId])).rows[0]; await client.query('INSERT INTO route_checkpoints (route_id,checkpoint_id,sequence) SELECT $1, x.id, x.sequence FROM jsonb_to_recordset($2::jsonb) AS x(id text, sequence int)', [inserted.id, JSON.stringify(checkpointIds.map((id, index) => ({ id, sequence: index + 1 })))]); await writeEvent(client, { org: organizationId, eventId, routeId: inserted.id, type: 'ROUTE_CREATED', actorId, metadata: { name: text(input.name, 120, true), checkpointCount: checkpoints.length, routingProvider: routed.provider, distanceMeters: routed.distanceMeters, durationSeconds: routed.durationSeconds } }); return { route: await addProgress(client, organizationId, eventId, await getRow(client, organizationId, eventId, inserted.id)) }; });

const updateRoute = ({ organizationId, eventId, routeId, actorId, input }) => db.withTenantTransaction(organizationId, async (client) => { const current = await getRow(client, organizationId, eventId, routeId, true); if (!current) throw new AppError('Ruta no encontrada.', 404, 'NOT_FOUND'); const hasCheckpointChange = Object.prototype.hasOwnProperty.call(input, 'checkpointIds'); const hasGeometryChange = Object.prototype.hasOwnProperty.call(input, 'geometry'); const structural = STRUCTURAL_FIELDS.some((field) => Object.prototype.hasOwnProperty.call(input, field)); if (hasGeometryChange && !hasCheckpointChange) throw new AppError('La geometría de una ruta se calcula automáticamente a partir de sus checkpoints.', 400, 'ROUTE_GEOMETRY_READ_ONLY'); if (['COMPLETED', 'CANCELLED'].includes(current.status)) throw new AppError('La ruta cerrada es de solo lectura.', 409, 'ROUTE_CLOSED'); const name = Object.prototype.hasOwnProperty.call(input, 'name') ? text(input.name, 120, true) : current.name; const description = Object.prototype.hasOwnProperty.call(input, 'description') ? text(input.description, 2000) : current.description; let geometry = current.geometry; let ids = current.checkpoint_items.map((item) => item.checkpointId); if (hasCheckpointChange) ids = normalizeCheckpointIds(input.checkpointIds); if (structural) { const { checkpoints } = await eventAndCheckpoints(client, organizationId, eventId, ids); if (hasCheckpointChange) geometry = (await calculateRoute({ points: checkpointPoints(checkpoints), profile: input.profile })).geometry; } await client.query('UPDATE routes SET name=$1,description=$2,geometry=$3::jsonb,updated_at=NOW() WHERE id=$4 AND organization_id=$5 AND event_id=$6', [name, description, JSON.stringify(geometry), routeId, organizationId, eventId]); if (hasCheckpointChange) { await client.query('DELETE FROM route_checkpoints WHERE route_id=$1', [routeId]); await client.query('INSERT INTO route_checkpoints (route_id,checkpoint_id,sequence) SELECT $1, x.id, x.sequence FROM jsonb_to_recordset($2::jsonb) AS x(id text, sequence int)', [routeId, JSON.stringify(ids.map((id, index) => ({ id, sequence: index + 1 })))]); } await writeEvent(client, { org: organizationId, eventId, routeId, type: 'ROUTE_UPDATED', actorId, metadata: hasCheckpointChange ? { checkpointCount: ids.length, routeRecalculated: true } : {} }); return { route: await addProgress(client, organizationId, eventId, await getRow(client, organizationId, eventId, routeId)) }; });

const transitionRoute = ({ organizationId, eventId, routeId, actorId, status }) => db.withTenantTransaction(organizationId, async (client) => { if (!STATUSES.includes(status)) throw new AppError('Estado de ruta no válido.', 400, 'INVALID_ROUTE_STATUS'); const current = await getRow(client, organizationId, eventId, routeId, true); if (!current) throw new AppError('Ruta no encontrada.', 404, 'NOT_FOUND'); if (!TRANSITIONS[current.status].includes(status)) throw new AppError('Transición de ruta no permitida.', 409, 'INVALID_ROUTE_TRANSITION'); if (status === 'ACTIVE' && current.checkpoint_items.length < 2) throw new AppError('Una ruta necesita al menos dos checkpoints.', 400, 'ROUTE_MIN_CHECKPOINTS'); await client.query('UPDATE routes SET status=$1,updated_at=NOW() WHERE id=$2 AND organization_id=$3 AND event_id=$4', [status, routeId, organizationId, eventId]); const eventType = status === 'ACTIVE' ? 'ROUTE_ACTIVATED' : `ROUTE_${status}`; await writeEvent(client, { org: organizationId, eventId, routeId, type: eventType, actorId }); return { route: await addProgress(client, organizationId, eventId, await getRow(client, organizationId, eventId, routeId)) }; });

const changeStaffAssignment = ({ organizationId, eventId, routeId, staffId, actorId, assigned }) => db.withTenantTransaction(organizationId, async (client) => {
  const route = await getRow(client, organizationId, eventId, routeId, true);
  if (!route) throw new AppError('Ruta no encontrada.', 404, 'NOT_FOUND');
  if (['COMPLETED', 'CANCELLED'].includes(route.status)) throw new AppError('La ruta cerrada es de solo lectura.', 409, 'ROUTE_CLOSED');
  const staff = (await client.query("SELECT id, full_name FROM staff WHERE id = $1 AND organization_id = $2 AND event_id = $3 AND status = 'active' LIMIT 1", [staffId, organizationId, eventId])).rows[0];
  if (!staff && assigned) throw new AppError('El staff no pertenece al evento o no está activo.', 400, 'STAFF_NOT_ELIGIBLE');
  if (assigned) {
    const inserted = await client.query('INSERT INTO route_staff_assignments (organization_id, event_id, route_id, staff_id, assigned_by) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (route_id, staff_id) DO NOTHING RETURNING assigned_at', [organizationId, eventId, routeId, staffId, actorId]);
    if (!inserted.rows[0]) return { changed: false, ...(await assignmentData(client, organizationId, eventId, routeId)) };
    await client.query("INSERT INTO operational_events (organization_id,event_id,type,source_entity_id,occurrence_key,occurred_at,metadata) VALUES ($1,$2,'ROUTE_STAFF_ASSIGNED',$3,$4,NOW(),$5::jsonb) ON CONFLICT (organization_id,occurrence_key) DO NOTHING", [organizationId, eventId, routeId, `route:${routeId}:staff:${staffId}:assigned:${inserted.rows[0].assigned_at.toISOString()}`, JSON.stringify({ routeName: route.name, staffName: staff.full_name, staffId })]);
  } else {
    const existing = (await client.query('SELECT assigned_at FROM route_staff_assignments WHERE organization_id = $1 AND event_id = $2 AND route_id = $3 AND staff_id = $4 FOR UPDATE', [organizationId, eventId, routeId, staffId])).rows[0];
    if (!existing) return { changed: false, ...(await assignmentData(client, organizationId, eventId, routeId)) };
    await client.query('DELETE FROM route_staff_assignments WHERE organization_id = $1 AND event_id = $2 AND route_id = $3 AND staff_id = $4', [organizationId, eventId, routeId, staffId]);
    await client.query("INSERT INTO operational_events (organization_id,event_id,type,source_entity_id,occurrence_key,occurred_at,metadata) VALUES ($1,$2,'ROUTE_STAFF_UNASSIGNED',$3,$4,NOW(),$5::jsonb) ON CONFLICT (organization_id,occurrence_key) DO NOTHING", [organizationId, eventId, routeId, `route:${routeId}:staff:${staffId}:unassigned:${existing.assigned_at.toISOString()}`, JSON.stringify({ routeName: route.name, staffId })]);
  }
  return { changed: true, ...(await assignmentData(client, organizationId, eventId, routeId)) };
});

const deleteRoute = ({ organizationId, eventId, routeId, actorId }) => db.withTenantTransaction(organizationId, async (client) => {
  const route = await getRow(client, organizationId, eventId, routeId, true);
  if (!route) throw new AppError('Ruta no encontrada.', 404, 'NOT_FOUND');
  await client.query('DELETE FROM routes WHERE id=$1 AND organization_id=$2 AND event_id=$3', [routeId, organizationId, eventId]);
  await writeEvent(client, { org: organizationId, eventId, routeId, type: 'ROUTE_DELETED', actorId, metadata: { name: route.name, previousStatus: route.status } });
  return { deleted: true, routeId };
});

module.exports = { STATUSES, TRANSITIONS, normalizeGeometry, normalizeCheckpointIds, listRoutes, getRoute, createRoute, updateRoute, transitionRoute, addProgress, changeStaffAssignment, deleteRoute };
