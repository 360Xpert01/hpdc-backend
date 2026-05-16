'use strict';

const { logger } = require('../utils/logger');
const { HTTP_STATUS, ERROR_MESSAGES } = require('../utils/constants');
const { getRedis } = require('../config/cache.config');

const BLOCKLIST_PREFIX = 'jwt:blocklist';

const authHook = async (request, reply) => {
  try {
    // Public routes — skip authentication entirely
    const publicRoutes = [
      '/health',
      '/metrics',
      '/documentation',
      '/api/v1/auth/register',
      '/api/v1/auth/login',
      '/api/v1/auth/verifyOtp',
      '/api/v1/auth/resendOtp',
      '/api/v1/auth/forgot-password',
      '/api/v1/auth/reset-password',
      '/api/v1/auth/refresh',
      // Certificate public routes — the whole prefix is public so the
      // registry, stats, and single-cert GET endpoints are unauthenticated.
      // POST and PATCH are protected at the route level via requireRole('admin').
      '/api/v1/certificate'
      // NOTE: /api/v1/auth/logout is intentionally NOT here — it requires auth.
    ];

    const isPublicRoute = publicRoutes.some(route =>
      request.url === route || request.url.startsWith(route + '?') || request.url.startsWith(route + '/')
    );

    if (isPublicRoute) return;

    // Check authorization header
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      return reply.code(HTTP_STATUS.UNAUTHORIZED).send({
        error: ERROR_MESSAGES.UNAUTHORIZED,
        message: 'Missing authorization header'
      });
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
      return reply.code(HTTP_STATUS.UNAUTHORIZED).send({
        error: ERROR_MESSAGES.UNAUTHORIZED,
        message: 'Invalid authorization format'
      });
    }

    const token = parts[1];

    let decoded;
    try {
      decoded = await request.server.jwt.verify(token);
    } catch (error) {
      if (error.code === 'FAST_JWT_EXPIRED') {
        return reply.code(HTTP_STATUS.UNAUTHORIZED).send({
          error: ERROR_MESSAGES.INVALID_TOKEN,
          message: 'Token has expired'
        });
      }
      return reply.code(HTTP_STATUS.UNAUTHORIZED).send({
        error: ERROR_MESSAGES.INVALID_TOKEN,
        message: 'Invalid token'
      });
    }

    // Check Redis blocklist — catches tokens revoked via logout.
    // One extra GET per authenticated request (~sub-ms when Redis is healthy).
    if (decoded.jti) {
      const redis = getRedis();
      const blocklisted = await redis.get(`${BLOCKLIST_PREFIX}:${decoded.jti}`);
      if (blocklisted) {
        return reply.code(HTTP_STATUS.UNAUTHORIZED).send({
          error: ERROR_MESSAGES.UNAUTHORIZED,
          message: 'Token has been revoked'
        });
      }
    }

    // Verify user still exists
    const userRepository = request.server.container.resolve('userRepository');
    const user = await userRepository.findById(decoded.sub || decoded.id);

    if (!user) {
      return reply.code(HTTP_STATUS.UNAUTHORIZED).send({
        error: ERROR_MESSAGES.UNAUTHORIZED,
        message: 'User not found'
      });
    }

    // Attach user to request — include role so requireRole works
    request.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      token_version: user.token_version
    };

    logger.debug('User authenticated: ' + user.email);

  } catch (error) {
    logger.error('Auth hook error: ' + error.message);
    return reply.code(HTTP_STATUS.INTERNAL_SERVER_ERROR).send({
      error: ERROR_MESSAGES.INTERNAL_ERROR,
      message: 'Authentication error'
    });
  }
};

/**
 * Role-based access control — use as a per-route preHandler.
 */
const requireRole = (...allowedRoles) => {
  return async (request, reply) => {
    if (!request.user) {
      return reply.code(HTTP_STATUS.UNAUTHORIZED).send({
        error: ERROR_MESSAGES.UNAUTHORIZED,
        message: 'Authentication required'
      });
    }

    if (!allowedRoles.includes(request.user.role)) {
      logger.warn('Access denied', {
        userId: request.user.id,
        userRole: request.user.role,
        requiredRoles: allowedRoles,
        path: request.url
      });

      return reply.code(HTTP_STATUS.FORBIDDEN).send({
        error: ERROR_MESSAGES.FORBIDDEN,
        message: 'Insufficient permissions'
      });
    }
  };
};

/**
 * Optional auth — attaches user if a valid token is present, but does not 401 if absent.
 */
const optionalAuth = async (request, reply) => {
  const authHeader = request.headers.authorization;
  if (!authHeader) return;

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) return;

  try {
    const decoded = await request.server.jwt.verify(parts[1]);
    const userRepository = request.server.container.resolve('userRepository');
    const user = await userRepository.findById(decoded.sub || decoded.id);
    if (user) {
      request.user = {
        id: user.id,
        email: user.email,
        role: user.role,
        token_version: user.token_version
      };
    }
  } catch (_) {
    // Silently ignore token errors for optional auth
  }
};

module.exports = { authHook, requireRole, optionalAuth };
