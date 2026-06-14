const mongoose = require('mongoose');

// Telemetry schema and model for robot messages
const telemetrySchema = new mongoose.Schema({
  robotId: { type: String, required: true, index: true },
  batteryPercentage: { type: Number, required: true, min: 0, max: 100 },
  wifiSignalStrength: { type: Number, required: true },
  isCharging: { type: Boolean, required: true },
  temperature: { type: Number, required: true },
  memoryUsage: { type: Number, required: true, min: 0, max: 100 },
  timestamp: { type: Date, required: true, index: true }
});

telemetrySchema.index({ robotId: 1, timestamp: -1 });

let Telemetry;

const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/robot-fleet';
  try {
    await mongoose.connect(mongoUri, {});
    console.log('✅ Connected to MongoDB', mongoUri);

    // Initialize model after connection (safe if models already exist)
    try {
      Telemetry = mongoose.model('Telemetry');
    } catch (err) {
      Telemetry = mongoose.model('Telemetry', telemetrySchema);
    }

    // Ensure indexes are created
    await Telemetry.createIndexes();
  } catch (error) {
    console.error('Error connecting to MongoDB', error);
    process.exit(1);
  }
};

module.exports = {
  connectDB,
  models: {
    get Telemetry() {
      return Telemetry;
    }
  },
};
