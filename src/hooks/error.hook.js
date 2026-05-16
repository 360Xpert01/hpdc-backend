const { logger, logError } = require('../utils/logger');
const { HTTP_STATUS, ERROR_MESSAGES } = require('../utils/constants');

// Safe public messages keyed by HTTP status code.
// In production the client receives only these strings — never an internal
// error.message which could leak stack traces, table names, or business logic.
// The full error.message is always logged server-side via logError().
const HTTP_SAFE_MESSAGES = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  423: 'Locked',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
};

const isDevelopment = process.env.NODE_ENV !== 'production';

const errorHook = async (request, reply, error) => {
  // Log the error with context — always log the real message server-side.
  logError(error, {
    requestId: request.id,
    method: request.method,
    url: request.url,
    userId: request.user?.id,
    ip: request.ip
  });

  // Ajv validation errors carry field-level detail that is not sensitive
  // (e.g. "body must have required property 'email'"). Keep the full detail
  // so the client can correct its request without a round-trip.
  if (error.code === 'FST_ERR_VALIDATION' || error.validation) {
    return reply.code(HTTP_STATUS.BAD_REQUEST).send({
      success: false,
      error: 'Bad Request',
      message: error.message,
      validation: error.validation
    });
  }

  if (error.name === 'SequelizeValidationError') {
    return reply.code(HTTP_STATUS.BAD_REQUEST).send({
      success: false,
      error: 'Validation Error',
      message: isDevelopment ? 'Database validation failed' : HTTP_SAFE_MESSAGES[400],
      details: error.errors.map(e => ({
        field: e.path,
        message: e.message
      }))
    });
  }

  if (error.name === 'SequelizeUniqueConstraintError') {
    return reply.code(HTTP_STATUS.CONFLICT).send({
      success: false,
      error: 'Conflict',
      message: isDevelopment ? 'Duplicate entry found' : HTTP_SAFE_MESSAGES[409],
      details: isDevelopment ? error.errors.map(e => ({ field: e.path, message: e.message })) : undefined
    });
  }

  if (error.name === 'SequelizeForeignKeyConstraintError') {
    return reply.code(HTTP_STATUS.BAD_REQUEST).send({
      success: false,
      error: 'Constraint Error',
      message: isDevelopment ? 'Foreign key constraint failed' : HTTP_SAFE_MESSAGES[400]
    });
  }

  // Named application errors (thrown by mediators/services with a statusCode).
  // In production, replace the raw error.message with the safe public message
  // for that status code so we never leak internal phrasing.
  if (error.statusCode) {
    const safeMessage = isDevelopment
      ? error.message
      : (HTTP_SAFE_MESSAGES[error.statusCode] || 'Request failed');
    const responseBody = {
      success: false,
      error: error.name || 'Error',
      message: safeMessage,
      ...(isDevelopment && error.details ? { details: error.details } : {})
    };
    // Preserve machine-readable reason codes so FE can branch on specific cases
    // (e.g. PASSWORD_RESET_REQUIRED → redirect to forgot-password) without
    // relying on the human-readable message string.
    if (error.reason) responseBody.reason = error.reason;
    return reply.code(error.statusCode).send(responseBody);
  }

  // Default to internal server error
  reply.code(HTTP_STATUS.INTERNAL_SERVER_ERROR).send({
    success: false,
    error: ERROR_MESSAGES.INTERNAL_ERROR,
    message: isDevelopment ? error.message : HTTP_SAFE_MESSAGES[500],
    ...(isDevelopment && { stack: error.stack })
  });
};

// Not found handler
const notFoundHandler = (request, reply) => {
  reply.code(HTTP_STATUS.NOT_FOUND).send({
    error: 'Not Found',
    message: `Route ${request.method} ${request.url} not found`,
    statusCode: HTTP_STATUS.NOT_FOUND
  });
};

// Method not allowed handler
const methodNotAllowedHandler = (request, reply) => {
  reply.code(405).send({
    error: 'Method Not Allowed',
    message: `Method ${request.method} not allowed for ${request.url}`,
    statusCode: 405
  });
};

module.exports = {
  errorHook,
  notFoundHandler,
  methodNotAllowedHandler
};