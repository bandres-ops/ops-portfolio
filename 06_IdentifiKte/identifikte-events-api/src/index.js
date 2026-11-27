require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { z } = require('zod');
const app = require('./app');
const { PORT } = require('./config/env');
const { logger } = require('./config/logger');
const { corsOptions } = require('./config/appConfig');
const db = require('./config/database');
const { recordUnhandledError } = require('./observability/metrics');
const { declareWorker, registerWorker, heartbeatWorker, recordWorkerFailure, recordWorkerStopped } = require('./observability/workerHealth');
const { resolveEventAccess, verifyAccessToken, hasPermission, PERMISSIONS } = require('./middleware/auth');
const { runWithTenantContext } = require('./middleware/tenantContext');
const { createAdapter } = require('@socket.io/redis-adapter');
const { redisClient, USE_REDIS, connectRedis } = require('./config/redis');
const { Sentry } = require('./config/sentry');
const { authorizeSocketLocationUpdate } = require('./services/socketLocationAuthorization');
const { canJoinAttendanceRoom } = require('./services/socketAttendanceAuthorization');
const { startEmailWorker } = require('./workers/emailWorker');
const { startAutomationWorker } = require('./workers/automationWorker');
const { startConnectorExecutionWorker } = require('./workers/connectorExecutionWorker');
const { startPostEventReportWorker } = require('./workers/postEventReportWorker');
const { startFinanceWorker } = require('./workers/financeWorker');
const { recordValidStaffLocation, getCheckpointTransitionsForLocation } = require('./services/operationalAutomationService');
const { emitCheckpointCrossings } = require('./services/checkpointRealtimeService');
const { isFreshLocationSample } = require('./utils/locationFreshness');
const { presenceEvents } = require('./services/staffPresenceService');
const { systemAlertEvents } = require('./services/systemOperationalAlertService');
const { getVehiclePositionsForStaff } = require('./services/vehiclePositionService');
const { processVehicleLocation } = require('./services/vehicleTrackingService');
const { vehicleTrackingEvents } = require('./services/vehicleTrackingService');
const { vehicleOfflineAlertEvents } = require('./services/vehicleOfflineAlertService');
const { routeDeviationEvents } = require('./services/routeDeviationService');
const { vehicleCheckpointAlertEvents } = require('./services/vehicleCheckpointAlertService');
const { expireDueJobs: expireCardPrintJobs } = require('./services/cardPrintJobService');

const SOCKET_LOCATION_WINDOW_MS = 10 * 1000;
const SOCKET_LOCATION_MAX_UPDATES = 30;
const socketLocationRate = new Map();
let emailWorkerHandle = null;
let automationWorkerHandle = null;
let connectorExecutionWorkerHandle = null;
let postEventReportWorkerHandle = null;
let financeWorkerHandle = null;
let cardPrintExpiryTimer = null;
let shuttingDown = false;
const SHUTDOWN_DEADLINE_MS = 15 * 1000;

const shouldRunEmbeddedEmailWorker = () => {
  if (process.env.NODE_ENV === 'test') return false;
  return ['true', '1', 'yes'].includes(String(process.env.RUN_EMAIL_WORKER ?? 'true').toLowerCase());
};

const allowSocketLocationUpdate = (socketId) => {
  const now = Date.now();
  const recent = (socketLocationRate.get(socketId) || []).filter((time) => now - time < SOCKET_LOCATION_WINDOW_MS);
  if (recent.length >= SOCKET_LOCATION_MAX_UPDATES) {
    socketLocationRate.set(socketId, recent);
    return false;
  }
  recent.push(now);
  socketLocationRate.set(socketId, recent);
  return true;
};

// Schema for validating location update payloads from staff sockets.
const locationPayloadSchema = z.object({
  latitude: z.number({ required_error: 'latitude required', invalid_type_error: 'latitude must be a number' })
    .min(-90, 'latitude must be >= -90')
    .max(90, 'latitude must be <= 90'),
  longitude: z.number({ required_error: 'longitude required', invalid_type_error: 'longitude must be a number' })
    .min(-180, 'longitude must be >= -180')
    .max(180, 'longitude must be <= 180'),
  accuracy: z.number().positive().nullable().optional(),
  timestamp: z.string().datetime().optional(),
  eventId: z.string().uuid().optional(),
});

const shutdown = (signal, error = null) => {
  if (shuttingDown) return;
  shuttingDown = true;

  if (error) {
    logger.error({ err: error, signal }, 'Process shutdown triggered by fatal error');
  } else {
    logger.warn({ signal }, 'Process shutdown requested');
  }

  const forceExitTimer = setTimeout(() => {
    logger.error({ signal, deadlineMs: SHUTDOWN_DEADLINE_MS }, 'Shutdown deadline exceeded; forcing process exit');
    process.exit(1);
  }, SHUTDOWN_DEADLINE_MS);
  forceExitTimer.unref?.();

  void (async () => {
    try {
      await emailWorkerHandle?.stop();
      recordWorkerStopped('email');
      await automationWorkerHandle?.stop();
      recordWorkerStopped('automation');
      await connectorExecutionWorkerHandle?.stop();
      recordWorkerStopped('connector-execution');
      await postEventReportWorkerHandle?.stop();
      recordWorkerStopped('post-event-report');
      await financeWorkerHandle?.stop();
      recordWorkerStopped('finance');
      if (cardPrintExpiryTimer) clearInterval(cardPrintExpiryTimer);
    } catch (workerError) {
      logger.error({ err: workerError }, 'Embedded email worker shutdown failed');
    }

    io.close();
    server.close(() => {
      Promise.allSettled([
        db.pool.end(),
        USE_REDIS ? redisClient.quit().catch(() => {}) : Promise.resolve(),
      ]).finally(() => {
        clearTimeout(forceExitTimer);
        process.exit(error ? 1 : 0);
      });
    });
  })();
};

process.on('uncaughtException', (error) => {
  recordUnhandledError('uncaught_exception');
  if (process.env.SENTRY_DSN) Sentry.captureException(error);
  shutdown('uncaughtException', error);
});

process.on('unhandledRejection', (reason) => {
  recordUnhandledError('unhandled_rejection');
  const error = reason instanceof Error ? reason : new Error(String(reason));
  if (process.env.SENTRY_DSN) Sentry.captureException(error);
  shutdown('unhandledRejection', error);
});

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

const server = http.createServer(app);
const io = new Server(server, {
  cors: corsOptions,
});

if (process.env.NODE_ENV !== 'test' && USE_REDIS) {
  connectRedis().then(() => {
    const pubClient = redisClient.duplicate();
    const subClient = redisClient.duplicate();
    return Promise.all([pubClient.connect(), subClient.connect()]).then(() => {
      io.adapter(createAdapter(pubClient, subClient));
    });
  }).catch((err) => {
    logger.error({ err }, 'Failed to connect Redis adapter for Socket.IO');
  });
}

app.set('io', io);

presenceEvents.on('transition', ({ eventId, staffId, state, operationalEventId }) => {
  io.to(`event:${eventId}`).emit('staff:presence-update', { eventId, staffId, state, operationalEventId });
  if (operationalEventId) io.to(`event:${eventId}`).emit('operational.event', { id: operationalEventId, eventId, type: state === 'ONLINE' ? 'STAFF_ONLINE' : 'STAFF_OFFLINE' });
});
systemAlertEvents.on('transition', ({ eventId, state, alertId, operationalEventId }) => {
  io.to(`event:${eventId}`).emit('alert.updated', { eventId, alertId, type: state === 'DEGRADED' ? 'created' : 'resolved' });
  if (operationalEventId) io.to(`event:${eventId}`).emit('operational.event', { id: operationalEventId, eventId, type: state === 'DEGRADED' ? 'SYSTEM_DEGRADED' : 'SYSTEM_RECOVERED' });
});
vehicleTrackingEvents.on('transition', async (event) => {
  io.to(`event:${event.eventId}`).emit('operational.event', event);
  io.to(`event:${event.eventId}`).emit('vehicle.tracking.updated', { eventId: event.eventId, vehicleId: event.vehicleId, type: event.type });
});
vehicleOfflineAlertEvents.on('transition', (event) => {
  io.to(`event:${event.eventId}`).emit('alert.updated', { eventId: event.eventId, alertId: event.alertId, type: event.type, sourceType: 'vehicle' });
});
routeDeviationEvents.on('transition', (event) => {
  if (event.alertId) io.to(`event:${event.eventId}`).emit('alert.updated', { eventId: event.eventId, alertId: event.alertId, type: event.type, sourceType: 'vehicle' });
  if (event.id) io.to(`event:${event.eventId}`).emit('operational.event', { id: event.id, eventId: event.eventId, vehicleId: event.vehicleId, type: event.type });
});
vehicleCheckpointAlertEvents.on('transition', (event) => {
  if (event.alertId) io.to(`event:${event.eventId}`).emit('alert.updated', { eventId: event.eventId, alertId: event.alertId, type: event.type, sourceType: 'vehicle' });
});

io.use((socket, next) => {
  const token =
    socket.handshake.auth?.token ||
    socket.handshake.headers.authorization?.split(' ')[1];

  verifyAccessToken(token)
    .then((user) => {
      socket.data.user = user;
      return next();
    })
    .catch((err) => next(new Error(err.code || 'INVALID_TOKEN')));
});

io.on('connection', (socket) => {
  const requestedEventId = socket.handshake.auth?.eventId || socket.handshake.query?.eventId;
  const { user } = socket.data;

  const context = {
    ...(user.role === 'superadmin' || user.role === 'saas_owner'
      ? {
        scope: 'global',
        isSuperadmin: true,
        globalAuthorization: true,
        actor: { role: user.role, id: user.id },
        reason: 'authenticated-superadmin-socket',
      }
      : {
        scope: 'tenant',
        organizationId: user.organizationId || null,
        isSuperadmin: false,
        globalAuthorization: false,
      }),
  };

  runWithTenantContext(context, async () => {
    if (user.role === 'staff') {
      const staffResult = await db.query(
        `SELECT id FROM staff WHERE user_id = $1 AND organization_id = $2 AND status = 'active' ORDER BY created_at DESC LIMIT 1`,
        [user.id, user.organizationId]
      );
      if (!staffResult.rows[0]) {
        socket.disconnect(true);
        return;
      }
      socket.data.staffId = staffResult.rows[0].id;
      socket.join(`staff:${socket.data.staffId}`);
    }
    if (requestedEventId) {
      resolveEventAccess(user, requestedEventId)
        .then((access) => {
          if (!access.allowed) {
            logger.warn(
              { socketId: socket.id, userId: user.id, role: user.role, eventId: requestedEventId },
              'Socket event access denied'
            );
            socket.disconnect(true);
            return;
          }

          socket.data.eventId = requestedEventId;
          socket.data.eventAccess = access;
          socket.join(`event:${requestedEventId}`);
          if (canJoinAttendanceRoom(user, access, hasPermission)) {
            socket.join(`event:${requestedEventId}:attendance`);
          }
          if (hasPermission(access.permissions, PERMISSIONS.LOCATION_READ)) {
            socket.join(`event:${requestedEventId}:locations`);
            socket.data.locationRoom = true;
          }
          socket.data.authRevalidationTimer = setInterval(async () => {
            try {
              const freshUser = await verifyAccessToken(socket.handshake.auth?.token || socket.handshake.headers.authorization?.split(' ')[1]);
              const freshAccess = await resolveEventAccess(freshUser, requestedEventId);
              if (!freshAccess.allowed) throw new Error('EVENT_ACCESS_REVOKED');
              socket.data.user = freshUser;
              socket.data.eventAccess = freshAccess;
              if (canJoinAttendanceRoom(freshUser, freshAccess, hasPermission)) {
                socket.join(`event:${requestedEventId}:attendance`);
              }
              else socket.leave(`event:${requestedEventId}:attendance`);
              if (hasPermission(freshAccess.permissions, PERMISSIONS.LOCATION_READ)) {
                socket.join(`event:${requestedEventId}:locations`);
              } else {
                socket.leave(`event:${requestedEventId}:locations`);
              }
            } catch (error) {
              logger.warn({ socketId: socket.id, eventId: requestedEventId, code: error.code || error.message }, 'Socket authorization revalidation failed');
              socket.disconnect(true);
            }
          }, 60 * 1000);
          socket.data.authRevalidationTimer.unref?.();

          logger.info(
            { socketId: socket.id, userId: user.id, role: user.role, eventId: requestedEventId },
            'Socket connected'
          );
        })
        .catch((err) => {
          logger.error({ err, socketId: socket.id, userId: user.id }, 'Socket event access check failed');
          socket.disconnect(true);
        });
    } else {
      logger.info({ socketId: socket.id, userId: user.id, role: user.role, eventId: null }, 'Socket connected');
    }
  });

  socket.on('staff:update-location', async (data = {}, ack) => {
    runWithTenantContext(context, async () => {
      try {
      if (socket.data.user.role !== 'staff') {
        if (typeof ack === 'function') ack({ success: false, error: 'FORBIDDEN' });
        return;
      }

      // Validate payload with Zod schema for type safety and injection prevention
      const parsed = locationPayloadSchema.safeParse(data);
      if (!parsed.success) {
        if (typeof ack === 'function') ack({ success: false, error: 'INVALID_PAYLOAD', details: parsed.error.flatten() });
        return;
      }

      const { latitude, longitude, accuracy, timestamp: rawTimestamp, eventId: payloadEventId } = parsed.data;
      const eventId = socket.data.eventId;

      if (!allowSocketLocationUpdate(socket.id)) {
        if (typeof ack === 'function') ack({ success: false, error: 'RATE_LIMIT_EXCEEDED' });
        return;
      }

      const authorization = await authorizeSocketLocationUpdate({
        user: socket.data.user,
        socketEventId: eventId,
        payloadEventId,
      });

      if (!authorization.allowed) {
        if (typeof ack === 'function') ack({ success: false, error: authorization.error });
        return;
      }

      const { staffId } = authorization;

      const timestamp = rawTimestamp ? new Date(rawTimestamp) : new Date();

      const locationResult = await recordValidStaffLocation({
        organizationId: socket.data.user.organizationId,
        eventId,
        staffId,
        latitude,
        longitude,
        accuracy,
        timestamp,
      });
      if (!locationResult.accepted) {
        if (typeof ack === 'function') ack({ success: false, error: 'EVENT_NOT_ACTIVE' });
        return;
      }

      if (locationResult.operationalEventId) {
        io.to(`event:${eventId}`).emit('operational.event', {
          id: locationResult.operationalEventId,
          eventId,
          type: 'STAFF_GPS_RESTORED',
        });
      }
      if (locationResult.presenceChanged) {
        io.to(`event:${eventId}`).emit('staff:presence-update', { eventId, staffId, state: 'ONLINE', operationalEventId: locationResult.presenceOperationalEventId });
        if (locationResult.presenceOperationalEventId) io.to(`event:${eventId}`).emit('operational.event', { id: locationResult.presenceOperationalEventId, eventId, type: 'STAFF_ONLINE' });
      }

      const payload = {
        eventId,
        staffId,
        latitude,
        longitude,
        accuracy,
        timestamp: timestamp.toISOString(),
      };

      io.to(`event:${eventId}:locations`).emit('staff:locations-update', payload);
      try {
        await processVehicleLocation({ organizationId: socket.data.user.organizationId, eventId, staffId });
        const vehiclePositions = await getVehiclePositionsForStaff({ organizationId: socket.data.user.organizationId, eventId, staffId });
        vehiclePositions.forEach((vehicle) => io.to(`event:${eventId}`).emit('vehicle.position.updated', { eventId, vehicleId: vehicle.id, name: vehicle.name, type: vehicle.type, identifier: vehicle.identifier, status: vehicle.status, responsibleStaff: vehicle.responsibleStaff, route: vehicle.route, tracker: vehicle.tracker, tracking: vehicle.tracking }));
      } catch (vehicleError) {
        logger.warn({ err: vehicleError, eventId, staffId }, 'Vehicle position derivation failed after staff GPS ingest');
      }

      // Reuse the same persisted checkpoint transition path as HTTP location ingestion.
      if (!isFreshLocationSample(timestamp)) {
        logger.info({ eventId, staffId }, 'Skipped geofence transitions for a delayed staff GPS sample');
      } else {
        try {
          const crossings = await getCheckpointTransitionsForLocation({
            organizationId: socket.data.user.organizationId,
            eventId,
            staffId,
            latitude,
            longitude,
            accuracy,
            timestamp,
          });
          for (const crossing of crossings) {
            if (crossing.operationalEventId) io.to(`event:${eventId}`).emit('operational.event', {
              id: crossing.operationalEventId,
              eventId,
              type: crossing.type === 'enter' ? 'CHECKPOINT_REACHED' : 'CHECKPOINT_EXITED',
            });
          }
          emitCheckpointCrossings(io, eventId, crossings);
        } catch (geofenceErr) {
          logger.error({ err: geofenceErr, eventId, staffId }, 'Geofence check failed');
        }
      }

      if (typeof ack === 'function') ack({ success: true });
    } catch (err) {
      logger.error({ err, socketId: socket.id, userId: socket.data.user?.id }, 'Socket location update failed');
      if (typeof ack === 'function') ack({ success: false, error: 'SERVER_ERROR' });
    }
    });
  });

  socket.on('disconnect', () => {
    if (socket.data.authRevalidationTimer) clearInterval(socket.data.authRevalidationTimer);
  });

  socket.on('disconnect', () => {
    socketLocationRate.delete(socket.id);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    logger.info({ port: PORT }, 'IdentifiKte EVENTS API running');

    if (shouldRunEmbeddedEmailWorker()) declareWorker('email', { critical: true });
    declareWorker('automation', { critical: true });
    // Reconciliation can update payment/QR state; activation is an explicit operational decision.
    const financeEnabled = ['true', '1', 'yes'].includes(String(process.env.RUN_FINANCE_WORKER || 'false').toLowerCase());
    if (financeEnabled) {
      declareWorker('finance', { critical: true });
      void startFinanceWorker({ registerSignalHandlers: false }).then((worker) => {
        financeWorkerHandle = worker;
        registerWorker('finance', { critical: true });
        worker.done.catch((error) => recordWorkerFailure('finance', error));
      }).catch((error) => recordWorkerFailure('finance', error));
    }
    if (!['false', '0', 'no'].includes(String(process.env.RUN_CONNECTOR_EXECUTION_WORKER ?? 'true').toLowerCase())) {
      declareWorker('connector-execution', { critical: true });
    }
    if (!['false', '0', 'no'].includes(String(process.env.RUN_POST_EVENT_REPORT_WORKER ?? 'true').toLowerCase())) {
      declareWorker('post-event-report');
    }

    setInterval(() => {
      if (emailWorkerHandle) heartbeatWorker('email');
      if (automationWorkerHandle) heartbeatWorker('automation');
      if (connectorExecutionWorkerHandle) heartbeatWorker('connector-execution');
      if (postEventReportWorkerHandle) heartbeatWorker('post-event-report');
      if (financeWorkerHandle) heartbeatWorker('finance');
    }, 30 * 1000).unref();

    cardPrintExpiryTimer = setInterval(() => {
      expireCardPrintJobs().catch((error) => logger.error({ errorCode: error?.code || 'CARD_PRINT_EXPIRY_FAILED' }, 'Card print vault expiry sweep failed'));
    }, 60 * 1000);
    cardPrintExpiryTimer.unref();

    if (!shouldRunEmbeddedEmailWorker()) {
      logger.info({ runEmailWorker: false }, 'Embedded email worker disabled');
    } else {
      // npm run start executes db:migrate first. Starting here guarantees that
      // migrations succeeded and the HTTP server is already listening.
      void startEmailWorker({ registerSignalHandlers: false })
        .then((worker) => {
          emailWorkerHandle = worker;
          registerWorker('email', { critical: true });
          worker.done.catch((error) => {
            recordWorkerFailure('email', error);
            logger.error({ err: error, workerId: worker.workerId }, 'Embedded email worker stopped unexpectedly');
          });
        })
        .catch((error) => {
          logger.error({ err: error }, 'Embedded email worker failed to start');
        });
    }

    void startAutomationWorker({ registerSignalHandlers: false })
      .then((worker) => {
        automationWorkerHandle = worker;
        registerWorker('automation', { critical: true });
        worker.done.catch((error) => {
          recordWorkerFailure('automation', error);
          logger.error({ err: error, workerId: worker.workerId }, 'Automation worker stopped unexpectedly');
        });
      })
      .catch((error) => {
        logger.error({ err: error }, 'Automation worker failed to start');
      });

    if (!['false', '0', 'no'].includes(String(process.env.RUN_CONNECTOR_EXECUTION_WORKER ?? 'true').toLowerCase())) {
      void startConnectorExecutionWorker({ registerSignalHandlers: false })
        .then((worker) => {
          connectorExecutionWorkerHandle = worker;
          registerWorker('connector-execution', { critical: true });
          worker.done.catch((error) => { recordWorkerFailure('connector-execution', error); logger.error({ err: error, workerId: worker.workerId }, 'Connector execution worker stopped unexpectedly'); });
        })
        .catch((error) => logger.error({ err: error }, 'Connector execution worker failed to start'));
    }

    if (!['false', '0', 'no'].includes(String(process.env.RUN_POST_EVENT_REPORT_WORKER ?? 'true').toLowerCase())) {
      void startPostEventReportWorker({ registerSignalHandlers: false })
        .then((worker) => {
          postEventReportWorkerHandle = worker;
          registerWorker('post-event-report');
          worker.done.catch((error) => { recordWorkerFailure('post-event-report', error); logger.error({ err: error, workerId: worker.workerId }, 'Post-event report worker stopped unexpectedly'); });
        })
        .catch((error) => logger.error({ err: error }, 'Post-event report worker failed to start'));
    }
  });
}

module.exports = { app, server, io, shouldRunEmbeddedEmailWorker };
