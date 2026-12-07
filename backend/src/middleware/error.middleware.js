const { ZodError } = require('zod');
const env = require('../config/env');
const logger = require('../utils/logger');

class AppError extends Error {
  constructor(statusCode, code, message, details = []) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function formatErrorResponse(code, message, details = []) {
  return {
    success: false,
    error: {
      code,
      message,
      details,
    },
  };
}

function notFoundHandler(req, res) {
  res
    .status(404)
    .json(formatErrorResponse('NOT_FOUND', `Route ${req.method} ${req.path} not found`, []));
}

function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res
      .status(err.statusCode)
      .json(formatErrorResponse(err.code, err.message, err.details || []));
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return res
      .status(400)
      .json(formatErrorResponse('VALIDATION_ERROR', 'Validation failed', details));
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res
      .status(400)
      .json(formatErrorResponse('VALIDATION_ERROR', 'Invalid JSON payload', []));
  }

  if (err.name === 'MulterError') {
    return res.status(400).json(formatErrorResponse('VALIDATION_ERROR', err.message, []));
  }

  const statusCode = Number.isInteger(err.statusCode) ? err.statusCode : 500;
  const code = err.code || (statusCode === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
  const message =
    statusCode === 500 && env.isProduction
      ? 'An unexpected error occurred'
      : err.message || 'An unexpected error occurred';

  logger.error(
    {
      statusCode,
      code,
      method: req.method,
      path: req.baseUrl + (req.route ? req.route.path : req.path),
      errMessage: err.message,
    },
    'Unhandled request error'
  );

  return res.status(statusCode).json(formatErrorResponse(code, message, []));
}

module.exports = {
  AppError,
  formatErrorResponse,
  notFoundHandler,
  errorHandler,
};
