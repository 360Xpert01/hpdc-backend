'use strict';

const { logger } = require('../../../utils/logger');
const { HTTP_STATUS } = require('../../../utils/constants');

// ------------------------------------------------------------------
// Cookie helpers — @fastify/cookie is registered in app.js; reply.setCookie / clearCookie
// are available on every response.
// ------------------------------------------------------------------

const isProduction = () => process.env.NODE_ENV === 'production';

/**
 * Parse a JWT expiry string like "15m" or "7d" into seconds.
 * Used to set Max-Age on cookies so they align with token lifetimes.
 */
const parseExpiryToSeconds = (str) => {
  if (!str) return 3600;
  const match = str.match(/^(\d+)([smhd])$/);
  if (!match) return parseInt(str) || 3600;
  const [, n, unit] = match;
  const map = { s: 1, m: 60, h: 3600, d: 86400 };
  return parseInt(n) * map[unit];
};

const accessTokenMaxAge = parseExpiryToSeconds(process.env.JWT_EXPIRES_IN || '15m');
const refreshTokenMaxAge = parseExpiryToSeconds(process.env.JWT_REFRESH_EXPIRES_IN || '7d');

/**
 * Set both HttpOnly cookies using @fastify/cookie's reply.setCookie API.
 * - auth_token: Path=/, 15 min lifetime
 * - refresh_token: Path=/api/v1/auth/refresh, 7 day lifetime (narrower path prevents it
 *   from being sent on every request, limiting exposure)
 */
const setAuthCookies = (reply, accessToken, refreshToken) => {
  const base = {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'lax',
  };

  reply.setCookie('auth_token', accessToken, {
    ...base,
    path: '/',
    maxAge: accessTokenMaxAge,
  });

  reply.setCookie('refresh_token', refreshToken, {
    ...base,
    // Path=/api/v1/auth — narrower than / but covers both /auth/refresh and /auth/logout
    // so the browser sends it to both endpoints. Using /api/v1/auth/refresh alone would
    // prevent the logout handler from reading it, leaving refresh tokens un-revokable.
    path: '/api/v1/auth',
    maxAge: refreshTokenMaxAge,
  });
};

/**
 * Clear both auth cookies by setting Max-Age=0.
 * The path MUST match the original setCookie path exactly, otherwise the browser
 * considers them different cookies and won't clear the intended one.
 */
const clearAuthCookies = (reply) => {
  reply.clearCookie('auth_token', { path: '/' });
  reply.clearCookie('refresh_token', { path: '/api/v1/auth' });
};

// ------------------------------------------------------------------
// Controller
// ------------------------------------------------------------------
const authController = {
  async register(request, reply) {
    try {
      const authMediator = request.server.container.resolve('authMediator');
      const result = await authMediator.register(request.body);
      const { accessToken, refreshToken } = result.data;
      setAuthCookies(reply, accessToken, refreshToken);
      // Return accessToken in body; refreshToken is cookie-only
      return reply.code(HTTP_STATUS.CREATED).send({
        success: result.success,
        data: {
          user: result.data.user,
          accessToken
        },
        message: result.message
      });
    } catch (error) {
      logger.error('Register failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  async login(request, reply) {
    try {
      const authMediator = request.server.container.resolve('authMediator');
      const result = await authMediator.login(request.body);
      const { accessToken, refreshToken } = result.data;
      setAuthCookies(reply, accessToken, refreshToken);
      return reply.code(HTTP_STATUS.OK).send({
        success: result.success,
        data: {
          user: result.data.user,
          accessToken
        },
        message: result.message
      });
    } catch (error) {
      logger.error('Login failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  async verifyOtp(request, reply) {
    try {
      const authMediator = request.server.container.resolve('authMediator');
      const result = await authMediator.verifyOtp(request.body);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('VerifyOtp failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  async resendOtp(request, reply) {
    try {
      const authMediator = request.server.container.resolve('authMediator');
      const result = await authMediator.resendOtp(request.body);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('ResendOtp failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  async forgotPassword(request, reply) {
    try {
      const authMediator = request.server.container.resolve('authMediator');
      const result = await authMediator.forgotPassword(request.body);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('ForgotPassword failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  async resetPassword(request, reply) {
    try {
      const authMediator = request.server.container.resolve('authMediator');
      const result = await authMediator.resetPassword(request.body);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('ResetPassword failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  async refresh(request, reply) {
    try {
      // @fastify/cookie populates request.cookies. Fall back to body for non-browser clients.
      const refreshToken =
        request.cookies?.refresh_token ||
        request.body?.refreshToken;

      if (!refreshToken) {
        return reply.code(HTTP_STATUS.UNAUTHORIZED).send({ success: false, message: 'Refresh token required' });
      }

      const authMediator = request.server.container.resolve('authMediator');
      const result = await authMediator.refresh({ refreshToken });
      const { accessToken, refreshToken: newRefresh } = result.data;
      setAuthCookies(reply, accessToken, newRefresh);
      return reply.code(HTTP_STATUS.OK).send({
        success: result.success,
        data: { accessToken },
        message: result.message
      });
    } catch (error) {
      logger.error('Refresh failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  async logout(request, reply) {
    try {
      const authMediator = request.server.container.resolve('authMediator');

      // --- Access token: extract jti + exp from the Bearer header ---
      // authHook has already verified this token, so re-decoding here is safe.
      const token = request.headers.authorization?.split(' ')[1];
      let accessJti, accessExp;
      if (token) {
        try {
          // jwt.decode (fast-jwt) does NOT verify signature — we only need jti/exp
          const decoded = request.server.jwt.decode(token);
          accessJti = decoded?.jti;
          accessExp = decoded?.exp;
        } catch (_) { /* authHook already validated — nothing to do */ }
      }

      // --- Refresh token: prefer HttpOnly cookie (set at login/register/refresh) ---
      // Fall back to request body for non-browser clients.
      const refreshToken =
        request.cookies?.refresh_token ||
        request.body?.refreshToken;

      await authMediator.logout({ accessJti, accessExp, refreshToken, userId: request.user?.id || null });
      clearAuthCookies(reply);
      return reply.code(HTTP_STATUS.NO_CONTENT).send();
    } catch (error) {
      logger.error('Logout failed: ' + error.message);
      // Logout is idempotent — always succeed, even if token extraction or blocklisting
      // throws. Cookies are cleared regardless.
      clearAuthCookies(reply);
      return reply.code(HTTP_STATUS.NO_CONTENT).send();
    }
  }
};

module.exports = { authController };
