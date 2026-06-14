const { App } = require('uWebSockets.js');
const qs = require('node:querystring');
const { connectDB, models } = require('./database/index.js');

const PORT = parseInt(process.env.PORT, 10) || 8080;
const dashboardClients = new Set();

const express = require('express');
const cors = require('cors');

const app = App({
  maxCompressedSize: 64 * 1024,
  maxBackpressure: 64 * 1024,
});

// lightweight Express app for HTTP endpoints
const httpApp = express();
httpApp.use(cors());
httpApp.use(express.json());

app.ws('/robots', {
  upgrade: (res, req, context) => {
    const secWebSocketKey = req.getHeader('sec-websocket-key');
    const secWebSocketProtocol = req.getHeader('sec-websocket-protocol');
    const secWebSocketExtensions = req.getHeader('sec-websocket-extensions');
    const query = qs.parse(req.getQuery()) || {};

    res.upgrade(
      {
        robotId: typeof query.robotId === 'string' ? query.robotId.trim() : '',
      },
      secWebSocketKey,
      secWebSocketProtocol,
      secWebSocketExtensions,
      context
    );
  },

  open: (ws) => {
    console.log(`Robot ${ws.robotId || 'unknown'} connected`);
  },

  message: async (ws, message) => {
    try {
      const payload = JSON.parse(Buffer.from(message).toString());
      const telemetry = {
        robotId: ws.robotId || String(payload.robotId || '').trim(),
        batteryPercentage: Number(payload.batteryPercentage),
        wifiSignalStrength: Number(payload.wifiSignalStrength),
        isCharging: Boolean(payload.isCharging),
        temperature: Number(payload.temperature),
        memoryUsage: Number(payload.memoryUsage),
        timestamp: payload.timestamp ? new Date(payload.timestamp) : new Date(),
      };

      if (!validateTelemetry(telemetry)) {
        console.warn('Invalid telemetry received:', telemetry);
        return;
      }

      if (models && models.Telemetry) {
        try {
          await models.Telemetry.create(telemetry);
        } catch (dbErr) {
          console.error('Error saving telemetry to DB:', dbErr);
        }
      }

      const msg = JSON.stringify({ type: 'telemetry', data: telemetry });
      dashboardClients.forEach((client) => {
        try {
          client.send(msg);
        } catch (err) {
          console.warn('Dashboard send error:', err.message || err);
          dashboardClients.delete(client);
        }
      });

      console.log(`Received telemetry from ${telemetry.robotId}`);
    } catch (error) {
      console.error('Error processing robot message:', error.message || error);
    }
  },

  close: (ws) => {
    console.log(`Robot ${ws.robotId || 'unknown'} disconnected`);
  },
});

app.ws('/dashboard', {
  open: (ws) => {
    console.log('Dashboard client connected');
    dashboardClients.add(ws);
  },

  message: (ws, message) => {
    try {
      const data = JSON.parse(Buffer.from(message).toString());
      console.log('Dashboard message:', data);
    } catch (error) {
      console.error('Error processing dashboard message:', error.message || error);
    }
  },

  close: (ws) => {
    console.log('Dashboard client disconnected');
    dashboardClients.delete(ws);
  },
});

function validateTelemetry(payload) {
  if (!payload || typeof payload !== 'object') return false;
  if (!isValidRobotId(payload.robotId)) return false;
  if (!isValidNumber(payload.batteryPercentage) || payload.batteryPercentage < 0 || payload.batteryPercentage > 100) return false;
  if (!isValidNumber(payload.wifiSignalStrength) || payload.wifiSignalStrength < -200 || payload.wifiSignalStrength > 0) return false;
  if (typeof payload.isCharging !== 'boolean') return false;
  if (!isValidNumber(payload.temperature) || payload.temperature < -50 || payload.temperature > 120) return false;
  if (!isValidNumber(payload.memoryUsage) || payload.memoryUsage < 0 || payload.memoryUsage > 100) return false;
  if (!isValidTimestamp(payload.timestamp)) return false;
  return true;
}

function isValidRobotId(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidTimestamp(value) {
  return value instanceof Date && !Number.isNaN(value.valueOf());
}

async function startServer() {
  await connectDB();

  // Mount express endpoints onto uWebSockets by running a small HTTP server
  const httpPort = PORT + 1; // lightweight HTTP server on PORT+1

  httpApp.get('/api/telemetry/:robotId', async (req, res) => {
    try {
      const robotId = req.params.robotId;
      const hours = Number(req.query.hours) || 6;
      const since = new Date(Date.now() - hours * 60 * 60 * 1000);
      const Telemetry = models.Telemetry;
      if (!Telemetry) return res.status(500).json({ error: 'Telemetry model not initialized' });

      const docs = await Telemetry.find({ robotId, timestamp: { $gte: since } }).sort({ timestamp: -1 }).limit(10000).lean();
      return res.json({ robotId, hours, count: docs.length, data: docs });
    } catch (err) {
      console.error('HTTP /api/telemetry error:', err.message || err);
      return res.status(500).json({ error: err.message || String(err) });
    }
  });

  httpApp.listen(httpPort, () => {
    console.log(`📡 HTTP API server listening on port ${httpPort}`);
  });

  app.listen(PORT, (token) => {
    if (token) {
      console.log(`🚀 Robot Fleet Server listening on port ${PORT}`);
    } else {
      console.error('❌ Failed to listen on port', PORT);
      process.exit(1);
    }
  });
}

startServer().catch((error) => {
  console.error('Failed to start server:', error.message || error);
  process.exit(1);
});

process.on('SIGINT', () => {
  console.log('\n📛 Shutting down server...');
  process.exit(0);
});
