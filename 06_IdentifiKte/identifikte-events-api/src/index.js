require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const { logger } = require('./config/logger');
const { requestLogger } = require('./middleware/requestLogger');
const { errorHandler } = require('./middleware/errorHandler');
const { apiRateLimiter } = require('./middleware/rateLimiters');

const authRoutes = require('./routes/auth');
const superadminRoutes = require('./routes/superadmin');
const adminRoutes = require('./routes/admin');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'] },
});

// Adjuntar io a app para usarlo en controllers cuando sea necesario
app.set('io', io);
app.set('trust proxy', 1);

// Middleware
app.use(requestLogger);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Healthcheck
app.get('/health', (req, res) => {
  res.json({ status: 'ok', app: 'IdentifiKte API', time: new Date().toISOString() });
});

// Rutas
app.use('/api', apiRateLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/superadmin', superadminRoutes);
app.use('/api/events', adminRoutes);

// Error handler global (debe ir al final)
app.use(errorHandler);

// Socket.io
io.on('connection', (socket) => {
  const { eventId } = socket.handshake.query;
  if (eventId) socket.join(`event:${eventId}`);
  logger.info({ socketId: socket.id, eventId: eventId || null }, 'Socket connected');

  socket.on('staff:update-location', (data) => {
    // Difundir a los admins de ese evento
    socket.to(`event:${data.eventId}`).emit('staff:locations-update', data);
  });

  socket.on('disconnect', () => {
    logger.info({ socketId: socket.id }, 'Socket disconnected');
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  logger.info({ port: PORT }, 'IdentifiKte EVENTS API running');
});
