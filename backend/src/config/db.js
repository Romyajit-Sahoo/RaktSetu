const mongoose = require('mongoose');
const env = require('./env');
const logger = require('../utils/logger');

/**
 * Returns 'connected' when Mongoose has an active connection, otherwise 'disconnected'.
 */
function getDbStatus() {
  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}

/**
 * Connects to MongoDB if MONGODB_URI is configured.
 * Never throws or crashes on missing URI or offline/Atlas failure so mock mode stays usable.
 */
async function connectDB(uri = env.mongodbUri) {
  if (!uri) {
    logger.warn('MONGODB_URI is not set; starting without a database connection');
    return { connected: false, reason: 'missing_uri' };
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    logger.info({ db: getDbStatus() }, 'MongoDB connected');
    return { connected: true };
  } catch (err) {
    // Log only the safe error message, never the connection string which may hold credentials.
    logger.error({ errMessage: err.message }, 'MongoDB connection failed; continuing offline');
    return { connected: false, reason: 'connection_failed' };
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDB,
  disconnectDB,
  getDbStatus,
};
