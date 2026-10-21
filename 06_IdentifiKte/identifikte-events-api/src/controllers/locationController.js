const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { logger } = require('../config/logger');
const { getVehiclePositionsForStaff } = require('../services/vehiclePositionService');
const { processVehicleLocation } = require('../services/vehicleTrackingService');
const { getCheckpointTransitionsForLocation } = require('../services/operationalAutomationService');
const { emitCheckpointCrossings } = require('../services/checkpointRealtimeService');
const { isFreshLocationSample } = require('../utils/locationFreshness');

/**
 * POST /api/events/:eventId/location
 *
 * Persiste la ubicacion actual del staff autenticado para el evento.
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
    // - scope === 'staff'  => el usuario es staff activo de este evento
    // - staffId            => id de la fila staff (no user_id)
    const { staffId, scope } = req.eventAccess;

    if (scope !== 'staff') {
      throw new AppError(
        'Solo el staff de campo puede reportar ubicacion',
        403,
        'FORBIDDEN'
      );
    }

    const ts = timestamp ? new Date(timestamp) : new Date();
    if (Number.isNaN(ts.getTime())) {
      throw new AppError('El campo timestamp no es una fecha valida', 400, 'VALIDATION_ERROR');
    }

    const result = await db.query(
      `INSERT INTO staff_locations
         (staff_id, event_id, latitude, longitude, accuracy, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, staff_id, event_id, latitude, longitude, accuracy, timestamp`,
      [staffId, eventId, latitude, longitude, accuracy, ts.toISOString()]
    );

    const location = result.rows[0];

    await db.query(
      `UPDATE staff
       SET last_active = $1,
           updated_at = NOW()
       WHERE id = $2`,
      [ts.toISOString(), staffId]
    );

    let checkpointTransitions = [];
    const locationAgeMs = Date.now() - ts.getTime();
    if (!isFreshLocationSample(ts)) {
      logger.info({ eventId, staffId, locationAgeMs }, 'Skipped geofence transitions for a delayed staff GPS sample');
    } else {
      try {
        checkpointTransitions = await getCheckpointTransitionsForLocation({
          organizationId: req.user.organizationId,
          eventId,
          staffId,
          latitude: Number(location.latitude),
          longitude: Number(location.longitude),
          accuracy: location.accuracy,
          timestamp: new Date(location.timestamp),
        });
      } catch (geofenceError) {
        logger.error({ err: geofenceError, eventId, staffId }, 'Geofence check failed after HTTP staff GPS ingest');
      }
    }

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
      for (const crossing of checkpointTransitions) {
        if (crossing.operationalEventId) io.to(`event:${eventId}`).emit('operational.event', {
          id: crossing.operationalEventId,
          eventId,
          type: crossing.type === 'enter' ? 'CHECKPOINT_REACHED' : 'CHECKPOINT_EXITED',
        });
      }
      emitCheckpointCrossings(io, eventId, checkpointTransitions);
      try {
        await processVehicleLocation({ organizationId: req.user.organizationId, eventId, staffId });
        const vehiclePositions = await getVehiclePositionsForStaff({ organizationId: req.user.organizationId, eventId, staffId });
        vehiclePositions.forEach((vehicle) => io.to(`event:${eventId}`).emit('vehicle.position.updated', { eventId, vehicleId: vehicle.id, name: vehicle.name, type: vehicle.type, identifier: vehicle.identifier, status: vehicle.status, responsibleStaff: vehicle.responsibleStaff, route: vehicle.route, tracker: vehicle.tracker, tracking: vehicle.tracking }));
      } catch (vehicleError) {
        logger.warn({ err: vehicleError, eventId, staffId }, 'Vehicle position derivation failed after HTTP staff GPS ingest');
      }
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
 * Devuelve la ultima ubicacion conocida de cada miembro de staff activo del evento.
 * Opcionalmente acepta ?history=true para devolver el historial completo de las
 * ultimas 4 horas (util para trazar recorridos en el mapa).
 *
 * Query: { history?: 'true' | 'false', hours?: number (1-24, default 4) }
 * Returns: { success, data: { locations, count } }
 */
const getLocations = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const organizationId = req.user?.organizationId;
    if (!organizationId) throw new AppError('Contexto de organización requerido', 403, 'FORBIDDEN');
    const history = req.query.history === 'true';
    const hours = Math.min(Math.max(Number(req.query.hours) || 4, 1), 24);

    let result;

    if (history) {
      // Historial completo de los ultimos N horas para todos los staff del evento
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
         JOIN staff s ON s.id = sl.staff_id AND s.organization_id = sl.organization_id
         WHERE sl.event_id = $1
           AND sl.organization_id = $2
           AND sl.timestamp >= NOW() - ($3 || ' hours')::INTERVAL
         ORDER BY sl.staff_id, sl.timestamp DESC`,
        [eventId, organizationId, hours]
      );
    } else {
      // Ultima posicion conocida por cada staff activo, incluyendo quienes
      // todavia no enviaron coordenadas.
      result = await db.query(
        `SELECT
           s.id AS staff_id,
           s.full_name,
           s.email,
           s.role,
           s.status AS staff_status,
           s.last_active,
           loc.id,
           loc.latitude,
           loc.longitude,
           loc.accuracy,
           loc.timestamp,
           COALESCE(loc.timestamp, s.last_active) AS last_seen_at,
           CASE
             WHEN COALESCE(loc.timestamp, s.last_active) IS NOT NULL
              AND COALESCE(loc.timestamp, s.last_active) >= NOW() - INTERVAL '2 minutes'
             THEN TRUE
             ELSE FALSE
           END AS is_online
         FROM staff s
         LEFT JOIN LATERAL (
           SELECT sl.id, sl.latitude, sl.longitude, sl.accuracy, sl.timestamp
           FROM staff_locations sl
           WHERE sl.staff_id = s.id
             AND sl.event_id = $1
             AND sl.organization_id = $2
           ORDER BY sl.timestamp DESC
           LIMIT 1
         ) loc ON TRUE
         WHERE s.event_id = $1
           AND s.organization_id = $2
           AND s.status = 'active'
         ORDER BY s.created_at ASC`,
        [eventId, organizationId]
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
