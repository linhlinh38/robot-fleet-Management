const { App } = require('uWebSockets.js');
const qs = require('node:querystring');
const { connectDB, models } = require('./database/index.js');

const PORT = process.env.PORT || 8080;

// Track connected dashboard clients so we can broadcast telemetry
const dashboardClients = new Set();

const app = App({
  // Configure for production
  maxCompressedSize: 64 * 1024,
  maxBackpressure: 64 * 1024,
}).ws('/robots', {
  // Robot WebSocket connection handler
  message: async (ws, message) => {
    try {
      const payload = JSON.parse(Buffer.from(message).toString());

      const telemetry = {
        robotId: ws.robotId || payload.robotId,
        batteryPercentage: Number(payload.batteryPercentage),
        wifiSignalStrength: Number(payload.wifiSignalStrength),
        isCharging: Boolean(payload.isCharging),
        temperature: Number(payload.temperature),
        memoryUsage: Number(payload.memoryUsage),
        timestamp: payload.timestamp ? new Date(payload.timestamp) : new Date()
      };

      if (!validateTelemetry(telemetry)) {
        console.warn('Invalid telemetry received:', telemetry);
        return;
      }

      // Persist to MongoDB if model is available
      if (models && models.Telemetry) {
        try {
          await models.Telemetry.create(telemetry);
        } catch (dbErr) {
          console.error('Error saving telemetry to DB:', dbErr);
        }
      }

      // Broadcast to all connected dashboard clients
      const msg = JSON.stringify({ type: 'telemetry', data: telemetry });
      dashboardClients.forEach((client) => {
        try {
          client.send(msg);
        } catch (e) {
          // ignore send errors per-client
        }
      });

      console.log(`Received telemetry from ${telemetry.robotId}`);
    } catch (error) {
      console.error('Error processing robot message:', error);
    }
  },

  open: (ws) => {
    console.log(`Robot ${ws.robotId} connected`);
  },

  upgrade: (res, req, context) => {
    const upgradeAborted = { aborted: false };
    const secWebSocketKey = req.getHeader('sec-websocket-key');
    const secWebSocketProtocol = req.getHeader('sec-websocket-protocol');
    const secWebSocketExtensions = req.getHeader('sec-websocket-extensions');
    const query = qs.parse(req.getQuery()) || {};

    setTimeout(async () => {
      if (upgradeAborted.aborted) return;
      res.cork(async () => {
        res.upgrade(
          {
            robotId: query.robotId,
          },
          secWebSocketKey,
          secWebSocketProtocol,
          secWebSocketExtensions,
          context
        );
      });
    }, 300);

    res.onAborted(() => {
      upgradeAborted.aborted = true;
    });
  },

  close: (ws) => {
    console.log(`Robot ${ws.robotId} disconnected`);
  }
});

app.ws('/dashboard', {
  message: (ws, message) => {
    try {
      const data = JSON.parse(Buffer.from(message).toString());
      // TODO: Handle dashboard-specific messages
      console.log('Dashboard message:', data);
    } catch (error) {
      console.error('Error processing dashboard message:', error);
    }
  },

  open: (ws) => {
    console.log('Dashboard client connected');
    dashboardClients.add(ws);
  },

  close: (ws, code, message) => {
    console.log('Dashboard client disconnected');
    dashboardClients.delete(ws);
  }

}).listen(PORT, (token) => {
  if (token) {
    console.log(`🚀 Robot Fleet Server listening on port ${PORT}`);
  } else {
    console.log('❌ Failed to listen on port', PORT);
    process.exit(1);
  }
});

// Initialize database connection
connectDB().catch(console.error);

// Robot telemetry handler: validate, store, and broadcast
// Note: the robots connect on the '/robots' path; message handler for robot sockets
// is defined earlier in the chained ws. We patch the robots message handler below
// by attaching a middleware-like wrapper to process messages.

// Helper: validate incoming telemetry payload
function validateTelemetry(payload) {
  const { batteryPercentage, wifiSignalStrength, isCharging, temperature, memoryUsage, timestamp } = payload || {};
  if (typeof batteryPercentage !== 'number') return false;
  if (typeof wifiSignalStrength !== 'number') return false;
  if (typeof isCharging !== 'boolean') return false;
  if (typeof temperature !== 'number') return false;
  if (typeof memoryUsage !== 'number') return false;
  if (!timestamp) return false;
  // further range checks
  if (batteryPercentage < 0 || batteryPercentage > 100) return false;
  if (memoryUsage < 0 || memoryUsage > 100) return false;
  return true;
}

// Replace the robots message handler with an enhanced one
// Find the existing robots ws route and patch its message handler
// (Simpler approach: attach a handler via app.publish is not used here)

// Because the server was created with chained ws calls above, we directly
// redefine the '/robots' route behavior by creating a small wrapper that
// listens on the same path and processes messages. For simplicity we rely
// on the existing message handler to have logged messages — here we add
// storage and broadcasting.

// Note: uWebSockets does not expose a simple API to modify an existing route
// after creation; instead we handle storage in the message handler above.
// To keep changes minimal we also listen on the same path by using the
// app.ws call again (uWebSockets allows multiple registrations but the
// first one wins). Given the existing message handler already logs, we will
// additionally process messages below by adding a global process that
// intercepts by monkey-patching console.log is not appropriate. Instead,
// we rely on the robot connections sending payloads to the '/robots' handler
// earlier; update that handler inline to perform DB writes and broadcasts.


// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n📛 Shutting down server...');
  process.exit(0);
});

module.exports = app;
