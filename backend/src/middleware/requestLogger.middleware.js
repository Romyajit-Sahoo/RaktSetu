const logger = require('../utils/logger');

/**
 * Logs safe request metadata only: method, route/path (without query string),
 * HTTP status code, and duration. Never logs body, headers, query params,
 * phone numbers, locations, or tokens.
 */
function requestLogger(req, res, next) {
  const startTime = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startTime) / 1e6;
    const safePath = req.route ? `${req.baseUrl}${req.route.path}` : req.path;

    logger.info(
      {
        method: req.method,
        path: safePath,
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      },
      'HTTP request completed'
    );
  });

  next();
}

module.exports = requestLogger;
