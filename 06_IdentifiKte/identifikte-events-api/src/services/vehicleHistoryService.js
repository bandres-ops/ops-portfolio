const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

const DEFAULT_WINDOW_MS = 2 * 60 * 60 * 1000;
const MAX_RANGE_MS = 24 * 60 * 60 * 1000;
const MAX_POINTS = 2000;

function parseDate(value, fallback, field) {
  if (value == null || value === '') return fallback;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new AppError(`${field} inválido.`, 400, 'INVALID_HISTORY_RANGE');
  return date;
}

function encodeCursor(date) { return Buffer.from(date.toISOString(), 'utf8').toString('base64url'); }
function decodeCursor(value) { return parseDate(Buffer.from(String(value), 'base64url').toString('utf8'), null, 'cursor'); }

async function getVehicleHistory({ organizationId, eventId, vehicleId, from, to, limit = MAX_POINTS, cursor = null }) {
  return db.withTenantTransaction(organizationId, async (client) => {
    const now = new Date();
    const end = parseDate(to, now, 'to');
    const start = parseDate(from, new Date(end.getTime() - DEFAULT_WINDOW_MS), 'from');
    if (end <= start || end.getTime() - start.getTime() > MAX_RANGE_MS) throw new AppError('El rango histórico debe ser positivo y no superar 24 horas.', 400, 'INVALID_HISTORY_RANGE');
    const pageSize = Math.min(Math.max(Number(limit) || MAX_POINTS, 1), MAX_POINTS);
    const params = [organizationId, eventId, vehicleId, start.toISOString(), end.toISOString()];
    const conditions = ['vta.organization_id = $1', 'vta.event_id = $2', 'vta.vehicle_id = $3', 'sl.timestamp >= GREATEST($4::timestamptz, vta.starts_at)', 'sl.timestamp <= LEAST($5::timestamptz, COALESCE(vta.ends_at, $5::timestamptz))'];
    if (cursor) { const decoded = decodeCursor(cursor); params.push(decoded.toISOString()); conditions.push(`sl.timestamp > $${params.length}`); }
    const result = await client.query(`SELECT DISTINCT ON (sl.timestamp, sl.latitude, sl.longitude) sl.latitude, sl.longitude, sl.accuracy, sl.timestamp AS captured_at FROM vehicle_tracker_assignments vta JOIN vehicles v ON v.id = vta.vehicle_id AND v.organization_id = vta.organization_id AND v.event_id = vta.event_id JOIN staff_locations sl ON sl.organization_id = vta.organization_id AND sl.event_id = vta.event_id AND sl.staff_id = vta.tracker_staff_id WHERE ${conditions.join(' AND ')} ORDER BY sl.timestamp ASC, sl.latitude, sl.longitude, sl.id ASC LIMIT ${pageSize + 1}`, params);
    if (result.rows.length === 0 && !(await client.query('SELECT id FROM vehicles WHERE id=$1 AND organization_id=$2 AND event_id=$3 AND archived_at IS NULL', [vehicleId, organizationId, eventId])).rows[0]) throw new AppError('Vehículo no encontrado.', 404, 'NOT_FOUND');
    const hasMore = result.rows.length > pageSize;
    const rows = (hasMore ? result.rows.slice(0, pageSize) : result.rows).map((row) => ({ lat: Number(row.latitude), lng: Number(row.longitude), accuracy: row.accuracy == null ? null : Number(row.accuracy), capturedAt: row.captured_at }));
    return { vehicle: { id: vehicleId }, range: { from: start.toISOString(), to: end.toISOString() }, points: rows, hasMore, nextCursor: hasMore ? encodeCursor(rows[rows.length - 1].capturedAt) : null };
  });
}

module.exports = { DEFAULT_WINDOW_MS, MAX_RANGE_MS, MAX_POINTS, getVehicleHistory };
