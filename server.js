import http from 'http';
import express from 'express';
import mongoose from 'mongoose';
import { createClient } from 'redis';
import { WebSocketServer } from 'ws';
import { validateEnv, config } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';

validateEnv();

const app = express();
app.use(express.json());
app.use(express.static('public'));

// Let the GitHub Pages deployment drive a locally running stack
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// --- Infrastructure clients ---
const redisClient = createClient({ url: config.redisUrl });

const iotSensorSchema = new mongoose.Schema({
  deviceId: {
    type: String,
    required: [true, 'Device ID is mandatory'],
    unique: true
  },
  sensorType: {
    type: String,
    enum: ['Temperature', 'Humidity', 'Lidar', 'Acoustic'],
    default: 'Temperature'
  },
  readings: [{
    value: Number,
    timestamp: { type: Date, default: Date.now }
  }],
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

const Sensor = mongoose.model('Sensor', iotSensorSchema);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectWithRetry(label, attemptFn, attempts = 10) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await attemptFn();
      console.log(`✅ Connected to ${label} (attempt ${i}).`);
      return;
    } catch (err) {
      console.error(`⏳ ${label} not ready (attempt ${i}/${attempts}): ${err.message}`);
      if (i === attempts) throw err;
      await sleep(2000);
    }
  }
}

// --- REST routes ---
app.get('/api/health', async (req, res, next) => {
  try {
    const mongoState = mongoose.connection.readyState; // 1 = connected
    const redisPing = await redisClient.ping();
    res.json({
      success: true,
      mongo: mongoState === 1 ? 'up' : `state:${mongoState}`,
      redis: redisPing === 'PONG' ? 'up' : 'down',
      nodeEnv: config.nodeEnv,
      uptimeSeconds: Math.round(process.uptime())
    });
  } catch (err) {
    next(err);
  }
});

app.get('/api/visits', async (req, res, next) => {
  try {
    const visits = await redisClient.incr('page_visits');
    res.json({
      success: true,
      totalVisits: visits,
      servedByHost: process.env.HOSTNAME
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/sensors', async (req, res, next) => {
  try {
    const sensor = await Sensor.create(req.body);
    res.status(201).json({ success: true, data: sensor });
  } catch (err) {
    err.statusCode = err.statusCode || 400;
    next(err);
  }
});

app.get('/api/sensors', async (req, res, next) => {
  try {
    const sensors = await Sensor.find({ isActive: true });
    res.json({ success: true, count: sensors.length, data: sensors });
  } catch (err) {
    next(err);
  }
});

// Deliberate failure route to prove the centralized error handler works
app.get('/api/boom', (req, res, next) => {
  const err = new Error('Simulated catastrophic failure');
  err.statusCode = 418;
  next(err);
});

// 404 catch-all forwarded to the centralized error handler
app.use((req, res, next) => {
  const err = new Error(`Route not found: ${req.method} ${req.originalUrl}`);
  err.statusCode = 404;
  next(err);
});

// Phase B: single point of failure capture — must be registered LAST
app.use(errorHandler);

// --- HTTP + WebSocket on one port (Weeks 5 & 6 unified) ---
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const connectedClients = new Set();

wss.on('connection', (socket, request) => {
  connectedClients.add(socket);
  console.log(`New WS client connected from ${request.socket.remoteAddress}`);

  socket.send(JSON.stringify({
    type: 'SYSTEM',
    message: 'Connected to Week 8 Midterm Real-Time Server',
    activeConnections: connectedClients.size
  }));

  socket.on('message', (data) => {
    try {
      const parsed = JSON.parse(data.toString());
      const broadcastPayload = JSON.stringify({
        type: 'BROADCAST',
        sender: parsed.username || 'Anonymous',
        text: parsed.text,
        timestamp: new Date().toLocaleTimeString()
      });
      connectedClients.forEach((client) => {
        if (client.readyState === client.OPEN) client.send(broadcastPayload);
      });
    } catch (err) {
      console.error('Failed to parse incoming frame:', err.message);
    }
  });

  socket.on('close', () => {
    connectedClients.delete(socket);
    console.log('WS client disconnected');
  });
});

// --- Boot sequence ---
await connectWithRetry('MongoDB', () => mongoose.connect(config.mongoUri));
await connectWithRetry('Redis', () => redisClient.connect());

server.listen(config.port, () => {
  console.log(`🚀 API + WS server listening on port ${config.port} [${config.nodeEnv}]`);
});
