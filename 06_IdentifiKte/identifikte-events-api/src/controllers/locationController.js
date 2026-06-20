const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { logger } = require('../config/logger');

/**
 * POST /api/events/:eventId/location
 *
 * Persiste la ubicación actual del staff autenticado para el evento.
 * Solo staff con acceso activo al evento puede usar este endpoint.
 *
 * Body: { latitude, longitude, accuracy?, timestamp? }
 * Returns: { success, data: { location } }
 */
const postLocation = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { latitude, longitude, accuracy = null, timestamp = null } = req.body;

    // req.eventAccess es poblado por requireEventAccess y garantiza:
    // · scope === 'staff'  → el usuario es staff activo de este evento
    // · staffId            → id de la fila staff (no user_id)
    const { staffId, scope } = req.eventAccess;

    if (scope !== 'staff') {
      // Admins y superadmins no tienen posición de campo
      throw new AppError(
        'Solo el staff de campo puede reportar ubicación',
        403,
        'FORBIDDEN'
      );
    }

    const ts = timestamp ? new Date(timestamp) : new Date();
    if (Number.isNaN(ts.getTime())) {
      throw new AppError('El campo timestamp no es una fecha válida', 400, 'VALIDATION_ERROR');
    }

    const result = await db.query(
      `INSERT INTO staff_locations
         (staff_id, event_id, latitude, longitude, accuracy, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, staff_id, event_id, latitude, longitude, accuracy, timestamp`,
      [staffId, eventId, latitude, longitude, accuracy, ts.toISOString()]
    );

    const location = result.rows[0];

    // Emitir en tiempo real a todos los conectados al evento (si hay Socket.IO)
    const io = req.app.get('io');
    if (io) {
      io.to(`event:${eventId}`).emit('staff:locations-update', {
        eventId,
        staffId,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        timestamp: location.timestamp,
      });
    }

    logger.info(
      { staffId, eventId, latitude, longitude },
      'Staff location recorded via HTTP'
    );

    res.status(201).json({ success: true, data: { location } });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/events/:eventId/locations
 *
 * Devuelve la última ubicación conocida de cada miembro de staff activo del evento.
 * Opcionalmente acepta ?history=true para devolver el historial completo de las
 * últimas 4 horas (útil para trazar recorridos en el mapa).
 *
 * Query: { history?: 'true' | 'false', hours?: number (1-24, default 4) }
 * Returns: { success, data: { locations, count } }
 */
const getLocations = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const history = req.query.history === 'true';
    const hours = Math.min(Math.max(Number(req.query.hours) || 4, 1), 24);

    let result;

    if (history) {
      // Historial completo de los últimos N horas para todos los staff del evento
      result = await db.query(
        `SELECT
           sl.id,
           sl.staff_id,
           sl.latitude,
           sl.longitude,
           sl.accuracy,
           sl.timestamp,
           s.full_name,
           s.role,
           s.email
         FROM staff_locations sl
         JOIN staff s ON s.id = sl.staff_id
         WHERE sl.event_id = $1
           AND sl.timestamp >= NOW() - ($2 || ' hours')::INTERVAL
         ORDER BY sl.staff_id, sl.timestamp DESC`,
        [eventId, hours]
      );
    } else {
      // Última posición conocida por cada staff activo (optimizado con DISTINCT ON)
      result = await db.query(
        `SELECT DISTINCT ON (sl.staff_id)
           sl.id,
           sl.staff_id,
           sl.latitude,
           sl.longitude,
           sl.accuracy,
           sl.timestamp,
           s.full_name,
           s.role,
           s.email,
           s.status AS staff_status
         FROM staff_locations sl
         JOIN staff s ON s.id = sl.staff_id
         WHERE sl.event_id = $1
           AND s.status = 'active'
         ORDER BY sl.staff_id, sl.timestamp DESC`,
        [eventId]
      );
    }

    res.json({
      success: true,
      data: {
        locations: result.rows,
        count: result.rowCount,
        ...(history && { hoursBack: hours }),
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { postLocation, getLocations };
