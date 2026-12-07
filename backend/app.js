const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const env = require('./src/config/env');
const requestLogger = require('./src/middleware/requestLogger.middleware');
const { baseRateLimiter } = require('./src/middleware/rateLimit.middleware');
const { AppError, notFoundHandler, errorHandler } = require('./src/middleware/error.middleware');
const apiRoutes = require('./src/routes');

const app = express();

const allowedOrigins = env.clientUrl
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new AppError(403, 'FORBIDDEN', 'Origin not allowed by CORS'));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

app.use('/api/v1', baseRateLimiter, apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
