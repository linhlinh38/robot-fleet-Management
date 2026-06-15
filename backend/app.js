const { App } = require('uWebSockets.js');
const qs = require('node:querystring');
const { connectDB, models } = require('./database/index.js');

const PORT = parseInt(process.env.PORT, 10) || 8080;
const dashboardClients = new Set();

const app = App({
  maxCompressedSize: 64 * 1024,
  maxBackpressure: 64 * 1024,
});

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

      broadcastTelemetry(telemetry);

      if (typeof process.send === 'function') {
        process.send({ type: 'telemetry', telemetry, origin: process.pid });
      }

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

function broadcastTelemetry(telemetry) {
  const msg = JSON.stringify({ type: 'telemetry', data: telemetry });
  dashboardClients.forEach((client) => {
    try {
      client.send(msg);
    } catch (err) {
      console.warn('Dashboard send error:', err.message || err);
      dashboardClients.delete(client);
    }
  });
}

if (typeof process.send === 'function') {
  process.on('message', (msg) => {
    if (msg && msg.type === 'telemetry' && msg.telemetry) {
      broadcastTelemetry(msg.telemetry);
    }
  });
}

async function startServer() {
  await connectDB();

  app.any('/api/telemetry/*', (res, req) => {
    const rawUrl = req.getUrl() || '';
    const rawPath = rawUrl.split('?')[0] || '';
    const robotId = rawPath.replace(/^\/api\/telemetry\//, '');
    const query = qs.parse(req.getQuery() || '');
    const hours = Number(query.hours) || 6;
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);
    const Telemetry = models.Telemetry;
    let aborted = false;

    res.onAborted(() => {
      aborted = true;
    });

    if (!robotId) {
      res.writeStatus('400 Bad Request');
      res.writeHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'robotId is required in the URL path' }));
      return;
    }

    if (!Telemetry) {
      res.writeStatus('500 Internal Server Error');
      res.writeHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Telemetry model not initialized' }));
      return;
    }

    Telemetry.find({ robotId, timestamp: { $gte: since } })
      .sort({ timestamp: -1 })
      .limit(10000)
      .lean()
      .then((docs) => {
        if (aborted) return;
        res.writeHeader('Content-Type', 'application/json');
        res.writeHeader('Access-Control-Allow-Origin', '*');
        res.end(JSON.stringify({ robotId, hours, count: docs.length, data: docs }));
      })
      .catch((err) => {
        if (aborted) return;
        console.error('HTTP /api/telemetry error:', err.message || err);
        res.writeStatus('500 Internal Server Error');
        res.writeHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: err.message || String(err) }));
      });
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

module.exports = { startServer };

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Failed to start server:', error.message || error);
    process.exit(1);
  });

  process.on('SIGINT', () => {
    console.log('\n📛 Shutting down server...');
    process.exit(0);
  });
}
