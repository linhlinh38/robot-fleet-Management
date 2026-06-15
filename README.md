# Robot Fleet Management Dashboard

A real-time robot fleet management system built with Node.js, React/Next.js, MongoDB, and uWebSockets.

## Project Overview

This project implements a complete Robot Fleet Management Dashboard with:

- **Q1**: Backend WebSocket message handler with MongoDB persistence
- **Q2**: Frontend dashboard with live updates and alert system
- **Q3**: Robot detail page with historical charts
- **Q4**: Backend clustering and Docker Compose containerization

## Quick Start

### Local Development (Single Instance)

```bash
# Terminal 1: Start MongoDB
docker run -d -p 27017:27017 mongo:6

# Terminal 2: Start Backend
cd backend
npm install
npm start

# Terminal 3: Start Frontend
cd frontend
npm install
npm run dev

# Terminal 4: Start Robot Simulator (optional)
cd backend
npm run simulator
```

Visit: http://localhost:3000

### Clustering Mode (Q4)

```bash
# Terminal 1: Start MongoDB
docker run -d -p 27017:27017 mongo:6

# Terminal 2: Start Clustered Backend (with 4 workers)
cd backend
npm install
set WORKERS=4
npm run cluster

# Terminal 3: Start Frontend
cd frontend
npm install
npm run dev
```

### Docker Compose (Full Stack)

```bash
# Single instance mode
docker compose up -d

# Clustering mode
set CLUSTER_MODE=cluster.js
set WORKERS=4
docker compose up -d

# View logs
docker compose logs -f backend

# Cleanup
docker compose down
```

## Project Structure

```
d:/source_code/
├── backend/
│   ├── app.js                 # Main WebSocket & HTTP server
│   ├── cluster.js             # Multi-worker clustering
│   ├── database/
│   │   ├── index.js           # MongoDB connection & models
│   │   └── models/            # Mongoose schemas
│   ├── simulator/
│   │   └── robot-simulator.js # Test robot data generator
│   ├── Dockerfile
│   ├── package.json
│   └── README.md
│
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx              # Dashboard (Q2)
│   │   │   ├── robot/[robotId]/
│   │   │   │   └── page.tsx          # Robot detail page (Q3)
│   │   │   └── layout.tsx
│   │   ├── hooks/
│   │   │   └── useWebSocket.ts       # WebSocket hook
│   │   └── types/
│   │       └── robot.ts              # TypeScript types
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   └── next.config.js
│
├── docker-compose.yml         # Main compose file
├── docker-compose.cluster.yml # Clustering override (optional)
├── Q4_VERIFICATION.md         # Detailed Q4 testing guide
├── Q4_QUICK_START.md         # Quick reference for Q4
└── README.md                  # This file
```

## API Documentation

### WebSocket Endpoints

#### `/robots` - Robot Telemetry WebSocket

Robot simulators connect here to send real-time telemetry.

**Query Parameters**:

```
?robotId=ROBOT_001
```

**Message Format**:

```json
{
  "robotId": "ROBOT_001",
  "batteryPercentage": 85,
  "wifiSignalStrength": -65,
  "isCharging": false,
  "temperature": 45.2,
  "memoryUsage": 62,
  "timestamp": "2026-06-15T10:30:00Z"
}
```

#### `/dashboard` - Dashboard Updates WebSocket

Frontend dashboard clients connect here to receive real-time updates.

**Broadcast Message**:

```json
{
  "type": "telemetry",
  "data": {
    /* telemetry object */
  }
}
```

### HTTP Endpoints

#### `GET /api/telemetry/<robotId>?hours=N`

Retrieve historical telemetry for a robot.

**Parameters**:

- `robotId` (path): Robot identifier
- `hours` (query): Time window in hours (default: 6)

**Response**:

```json
{
  "robotId": "ROBOT_001",
  "hours": 6,
  "count": 125,
  "data": [
    {
      "_id": "...",
      "robotId": "ROBOT_001",
      "batteryPercentage": 85,
      "wifiSignalStrength": -65,
      "isCharging": false,
      "temperature": 45.2,
      "memoryUsage": 62,
      "timestamp": "2026-06-15T10:30:00Z",
      "__v": 0
    }
    /* ... more telemetry records ... */
  ]
}
```

## Database Schema

### Telemetry Collection

```javascript
{
  robotId: String,          // Required, indexed
  batteryPercentage: Number, // 0-100
  wifiSignalStrength: Number, // -200 to 0 dBm
  isCharging: Boolean,
  temperature: Number,      // Celsius
  memoryUsage: Number,      // 0-100 percent
  timestamp: Date,          // Required, indexed
  __v: Number               // Version control
}
```

**Indexes**:

- `{ robotId: 1 }`
- `{ timestamp: 1 }`
- `{ robotId: 1, timestamp: -1 }`

## Features

### Q1: Backend WebSocket & Database ✓

- ✅ Real-time robot data reception via WebSocket
- ✅ Data validation with strict schema
- ✅ MongoDB persistence with indexes
- ✅ Live broadcast to connected clients

### Q2: Frontend Dashboard & Alerts ✓

- ✅ Live robot list with status indicators
- ✅ Real-time metrics display (battery, WiFi, temp, memory)
- ✅ **Low Battery Alert**: Triggers when battery < 20% AND not charging
- ✅ **Critical Battery Alert**: Triggers after 5 consecutive minutes below 20%
- ✅ Auto-refresh with WebSocket updates
- ✅ Test buttons for manual alert triggering

### Q3: Robot Detail Page ✓

- ✅ Historical charts (6 hours of data)
- ✅ Multiple metrics visualization (Recharts)
- ✅ Real-time data updates during viewing
- ✅ Navigation from dashboard
- ✅ Responsive design

### Q4: Clustering & Docker ✓

- ✅ Node.js cluster module with auto-restart
- ✅ Multiple workers on single port (load balanced by OS)
- ✅ Cross-worker telemetry relay via IPC
- ✅ Docker Compose with single and clustered modes
- ✅ Health checks and proper service dependencies
- ✅ Environment variable configuration

## Configuration

### Environment Variables

```bash
# Backend
PORT=8080                                  # Server port
MONGODB_URI=mongodb://localhost:27017/robot-fleet
NODE_ENV=production|development
CLUSTER_MODE=app.js|cluster.js            # Single or clustered
WORKERS=4                                  # Number of workers (clustering only)

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:8080
NODE_ENV=production|development
```

## Testing

### Test Robot Simulator

```bash
cd backend
npm run simulator
```

This connects to the WebSocket and sends random robot telemetry data every 2 seconds.

### Manual API Test

```bash
# Test clustering API
curl "http://127.0.0.1:8080/api/telemetry/test-robot?hours=1"

# Test WebSocket (with wscat)
npm install -g wscat
wscat -c ws://localhost:8080/robots?robotId=TEST_BOT
```

## Architecture

### Single Instance

```
Client (Browser)
    ↓
Frontend (Next.js) → WebSocket/HTTP ← Backend (uWebSockets)
                                          ↓
                                      MongoDB
```

### Clustered Mode (Q4)

```
Client (Browser)
    ↓
Frontend (Next.js) → WebSocket/HTTP ← Cluster Master Process
                                          ↓
                                    ┌─ Worker 1 (app.js)
                                    ├─ Worker 2 (app.js)  ← OS Load Balanced
                                    ├─ Worker 3 (app.js)
                                    └─ Worker 4 (app.js)
                                          ↓
                                      MongoDB
                                    (shared across all workers)
```

**Key Points**:

- Master process manages worker lifecycle
- All workers listen on port 8080 (OS kernel handles load balancing)
- Telemetry messages relayed through master IPC
- MongoDB connection pooled across all workers
- Auto-restart on worker crash

## Performance Considerations

- **Clustering**: Scales with available CPU cores
- **Database Indexing**: Queries optimized with composite indexes
- **WebSocket Broadcasting**: O(N) where N = connected clients
- **Memory**: Each worker maintains separate event listeners

## Troubleshooting

### MongoDB Connection Failed

```bash
# Ensure MongoDB is running
docker ps | grep mongo

# Or start fresh
docker run -d -p 27017:27017 mongo:6
```

### Port Already in Use

```bash
# Find process on port 8080
lsof -i :8080

# Kill it
kill -9 <PID>
```

### Docker Compose Won't Start

```bash
# Check logs
docker compose logs

# Verify Docker daemon
docker ps

# Rebuild images
docker compose build --no-cache
```

### Workers Crash in Clustering Mode

- Check MongoDB connection
- Review logs: `docker compose logs backend`
- Check environment variables set correctly

## Deployment

### Local Docker Compose

```bash
docker compose up -d
# Access: http://localhost:3000
```

### Production with Clustering

```bash
CLUSTER_MODE=cluster.js WORKERS=8 docker compose up -d
```

## Dependencies

### Backend

- `uWebSockets.js`: High-performance WebSocket server
- `mongoose`: MongoDB ODM
- `mongodb`: MongoDB driver
- `express`: HTTP utilities (if needed)
- `dotenv`: Environment configuration

### Frontend

- `next`: React framework
- `react`: UI library
- `ant-design`: UI components
- `recharts`: Charting library
- `ws`: WebSocket client

## Contributing

Follow this commit structure:

```
Q1: Backend setup and WebSocket handler
Q2: Frontend dashboard with alerts
Q3: Robot detail page with charts
Q4: Clustering and Docker Compose
```

## License

MIT

## Support
