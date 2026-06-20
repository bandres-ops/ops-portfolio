require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const { logger } = require('./config/logger');
const { requestLogger } = require('./middleware/requestLogger');
const { errorHandler } = require('./middleware/errorHandler');
const { apiRateLimiter } = require('./middleware/rateLimiters');
const { resolveEventAccess, verifyAccessToken } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const superadminRoutes = require('./routes/superadmin');
const adminRoutes = require('./routes/admin');
const publicRoutes = require('./routes/public');

const app = express();
const server = http.createServer(app);

const normalizeOrigin = (value) => {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return value.replace(/\/$/, '');
  }
};

const allowedOrigins = new Set(
  [
    process.env.FRONTEND_URL,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
  ]
    .map(normalizeOrigin)
    .filter(Boolean)
);

const corsOptions = {
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(normalizeOrigin(origin))) {
      return callback(null, true);
    }
    return callback(new Error(`CORS origin not allowed: ${origin}`));
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true,
};

const io = new Server(server, {
  cors: corsOptions,
});

// Adjuntar io a app para usarlo en controllers cuando sea necesario
app.set('io', io);
app.set('trust proxy', 1);

// Middleware
app.use(requestLogger);
app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// Healthcheck
app.get('/health', (req, res) => {
  res.json({ status: 'ok', app: 'IdentifiKte API', time: new Date().toISOString() });
});

// Rutas
app.use('/api', apiRateLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/superadmin', superadminRoutes);
app.use('/api/events', adminRoutes);
app.use('/api/public', publicRoutes);

// Error handler global (debe ir al final)
app.use(errorHandler);

// Socket.io
io.use((socket, next) => {
  const token =
    socket.handshake.auth?.token ||
    socket.handshake.headers.authorization?.split(' ')[1] ||
    socket.handshake.query?.token;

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

  socket.on('staff:update-location', async (data = {}, ack) => {
    try {
      if (socket.data.user.role !== 'staff') {
        if (typeof ack === 'function') ack({ success: false, error: 'FORBIDDEN' });
        return;
      }

      const eventId = socket.data.eventId || data.eventId;
      if (!eventId) {
        if (typeof ack === 'function') ack({ success: false, error: 'EVENT_REQUIRED' });
        return;
      }

      const access =
        socket.data.eventAccess?.eventId === eventId
          ? socket.data.eventAccess
          : await resolveEventAccess(socket.data.user, eventId);

      if (!access.allowed || access.scope !== 'staff') {
        if (typeof ack === 'function') ack({ success: false, error: 'FORBIDDEN' });
        return;
      }

      const latitude  = data.latitude  == null ? null : Number(data.latitude);
      const longitude = data.longitude == null ? null : Number(data.longitude);
      const accuracy  = data.accuracy  == null ? null : Number(data.accuracy);

      if (
        latitude  === null || longitude === null ||
        Number.isNaN(latitude) || Number.isNaN(longitude) ||
        (accuracy !== null && Number.isNaN(accuracy)) ||
        latitude  < -90  || latitude  > 90 ||
        longitude < -180 || longitude > 180
      ) {
        if (typeof ack === 'function') ack({ success: false, error: 'INVALID_PAYLOAD' });
        return;
      }

      const timestamp = data.timestamp ? new Date(data.timestamp) : new Date();

      // ── Persistir en DB ───────────────────────────────────────────────────
      const db = require('./config/database');
      await db.query(
        `INSERT INTO staff_locations (staff_id, event_id, latitude, longitude, accuracy, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [access.staffId, eventId, latitude, longitude, accuracy, timestamp.toISOString()]
      );

      await db.query(
        `UPDATE staff
         SET last_active = $1,
             updated_at = NOW()
         WHERE id = $2`,
        [timestamp.toISOString(), access.staffId]
      );

      const payload = {
        eventId,
        staffId: access.staffId,
        latitude,
        longitude,
        accuracy,
        timestamp: timestamp.toISOString(),
      };

      // ── Broadcast en tiempo real ──────────────────────────────────────────
      io.to(`event:${eventId}`).emit('staff:locations-update', payload);

      if (typeof ack === 'function') ack({ success: true });
    } catch (err) {
      logger.error({ err, socketId: socket.id, userId: socket.data.user?.id }, 'Socket location update failed');
      if (typeof ack === 'function') ack({ success: false, error: 'SERVER_ERROR' });
    }
  });

  socket.on('disconnect', () => {
    logger.info({ socketId: socket.id }, 'Socket disconnected');
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  logger.info({ port: PORT }, 'IdentifiKte EVENTS API running');
});
