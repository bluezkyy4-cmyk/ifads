require('dotenv').config();
require('express-async-errors');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { createAdapter } = require('@socket.io/redis-adapter');
const { createClient } = require('redis');
const prisma = require('./db/prisma');

const authRoutes = require('./routes/auth');
const scenarioRoutes = require('./routes/scenarios');
const missionRoutes = require('./routes/missions');
const firingTableRoutes = require('./routes/firingTables');
const computationRoutes = require('./routes/computations');
const stationRoutes = require('./routes/stations');
const gunlineRoutes = require('./routes/gunline');
const xoRoutes = require('./routes/xo');
const observerRoutes = require('./routes/observer');
const cffAlertRoutes = require('./routes/cffAlerts');
const observerAlertRoutes = require('./routes/observerAlerts');
const observerFireAlertRoutes = require('./routes/observerFireAlerts');
const operationalAlertRoutes = require('./routes/operationalAlerts');
const fdoWorkspaceRoutes = require('./routes/fdoWorkspaces');
const fdcHierarchyRoutes = require('./routes/fdcHierarchy');
const firingPlanRoutes = require('./routes/firingPlans');
const { setupSocketHandlers } = require('./socket/handlers');
const {
  disconnectReplacedUserSessions,
  notifyObserverAccessChange,
  observerScenarioRoom,
  userRoom,
} = require('./socket/rooms');
const { captureJsonResponse, installMutationEvents } = require('./middleware/mutationEvents');
const { closeRegistrationRateLimit } = require('./services/registrationRateLimit');

function parseOrigins() {
  const raw = process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || 'http://localhost:4702';
  return raw.split(',').map((item) => item.trim()).filter(Boolean);
}

function parsePrivateNetworkPorts() {
  const raw = process.env.CORS_PRIVATE_NETWORK_PORTS || '4702';
  return new Set(raw.split(',').map((item) => item.trim()).filter(Boolean));
}

const allowedOrigins = parseOrigins();
const privateNetworkPorts = parsePrivateNetworkPorts();

function isPrivateNetworkOrigin(origin) {
  if (process.env.CORS_ALLOW_PRIVATE_NETWORK !== 'true') return false;
  try {
    const url = new URL(origin);
    const host = url.hostname;
    const port = url.port || (url.protocol === 'https:' ? '443' : '80');
    if (!privateNetworkPorts.has(port)) return false;
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (/^127\./.test(host)) return true;
    if (/^10\./.test(host)) return true;
    if (/^192\.168\./.test(host)) return true;
    const match172 = host.match(/^172\.(\d+)\./);
    return Boolean(match172 && Number(match172[1]) >= 16 && Number(match172[1]) <= 31);
  } catch {
    return false;
  }
}

function isNgrokOrigin(origin) {
  if (process.env.CORS_ALLOW_NGROK !== 'true') return false;
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' && url.hostname.endsWith('.ngrok-free.app');
  } catch {
    return false;
  }
}

function corsOrigin(origin, callback) {
  if (
    !origin
    || allowedOrigins.includes('*')
    || allowedOrigins.includes(origin)
    || isPrivateNetworkOrigin(origin)
    || isNgrokOrigin(origin)
  ) {
    callback(null, true);
    return;
  }
  const error = new Error(`CORS origin not allowed: ${origin}`);
  error.status = 403;
  callback(error);
}

const app = express();
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback');
const server = http.createServer(app);
const redisClients = [];

const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

app.use(cors({ origin: corsOrigin, credentials: true }));
// MET worksheet records embed DA4200 evidence + Lazy Z diagram SVG, so the
// JSON body routinely exceeds Express's 100kb default (causes 413 on save).
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(captureJsonResponse);

// Attach io to req so routes can emit events
app.use((req, _res, next) => {
  const scenarioRooms = new Set();
  req.res.locals.scenarioRooms = scenarioRooms;
  req.io = {
    notifyObserverAccessChange: (userId) => notifyObserverAccessChange(io, userId),
    disconnectReplacedUserSessions: (userId, keepSessionId) => (
      disconnectReplacedUserSessions(io, userId, keepSessionId)
    ),
    refreshObservers: (scenarioId, eventId) => io.to(observerScenarioRoom(scenarioId))
      .emit('observer:refresh', { eventId, scenarioId }),
    toUser(userId) {
      return io.to(userRoom(userId));
    },
    to(room) {
      const normalizedRoom = String(room || '');
      if (normalizedRoom) scenarioRooms.add(normalizedRoom);
      return io.to(room);
    },
  };
  next();
});
app.use(installMutationEvents(prisma));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api/scenarios', scenarioRoutes);
app.use('/api/missions', missionRoutes);
app.use('/api/firing-tables', firingTableRoutes);
app.use('/api/compute', computationRoutes);
app.use('/api/gunline', gunlineRoutes);
app.use('/api/xo', xoRoutes);
app.use('/api/observer', observerRoutes);
app.use('/api/cff-alerts', cffAlertRoutes);
app.use('/api/observer-alerts', observerAlertRoutes);
app.use('/api/observer-fire-alerts', observerFireAlertRoutes);
app.use('/api/operational-alerts', operationalAlertRoutes);
app.use('/api/scenarios', fdcHierarchyRoutes);
app.use('/api/scenarios', fdoWorkspaceRoutes);
app.use('/api', stationRoutes);
app.use('/api', firingPlanRoutes);

setupSocketHandlers(io);

const PORT = process.env.PORT || 3001;

async function setupRedisAdapter() {
  const redisUrl = process.env.REDIS_URL;
  const redisRequired = process.env.NODE_ENV === 'production' && process.env.ALLOW_SINGLE_INSTANCE !== 'true';
  if (!redisUrl) {
    if (redisRequired) {
      throw new Error('REDIS_URL is required in production. Set ALLOW_SINGLE_INSTANCE=true only for a deliberate single-backend deployment.');
    }
    console.warn('REDIS_URL not set; Socket.IO using single-instance in-memory adapter');
    return;
  }

  try {
    const pubClient = createClient({ url: redisUrl });
    const subClient = pubClient.duplicate();
    pubClient.on('error', (error) => console.error('Redis pub client error', error));
    subClient.on('error', (error) => console.error('Redis sub client error', error));
    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient, subClient));
    redisClients.push(pubClient, subClient);
    console.log('Socket.IO Redis adapter enabled');
  } catch (error) {
    if (redisRequired) throw error;
    console.warn(`Redis unavailable; Socket.IO falling back to single instance: ${error.message}`);
  }
}

function closeServer() {
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`FDC Backend shutting down (${signal})`);
  try {
    io.close();
    await closeServer();
    await Promise.all([
      ...redisClients.map((client) => client.quit().catch(() => client.disconnect())),
      closeRegistrationRateLimit(),
    ]);
    await prisma.$disconnect();
  } catch (error) {
    console.error('Graceful shutdown failed', error);
    process.exitCode = 1;
  } finally {
    process.exit();
  }
}

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`FDC Backend port ${PORT} already in use. Stop the existing backend process or set PORT to another value.`);
    process.exit(1);
    return;
  }
  console.error('FDC Backend server error', error);
  process.exit(1);
});

app.use((err, req, res, _next) => {
  console.error('Unhandled request error', {
    method: req.method,
    path: req.originalUrl,
    userId: req.user?.id,
    message: err.message,
    stack: process.env.NODE_ENV === 'production' ? undefined : err.stack,
  });
  if (res.headersSent) return;
  const status = err.status || err.statusCode || 500;
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception', error);
  shutdown('uncaughtException');
});

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function start() {
  try {
    await setupRedisAdapter();
    server.listen(PORT, () => {
      console.log(`FDC Backend running on port ${PORT}`);
    });
  } catch (error) {
    console.error('FDC Backend startup failed', error.message);
    await prisma.$disconnect().catch(() => {});
    process.exit(1);
  }
}

start();
