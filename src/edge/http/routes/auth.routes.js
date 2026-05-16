'use strict';

const { authController } = require('../controllers/auth.controller');

const authRoutes = async (fastify) => {
  // ----------------------------------------------------------------
  // POST /api/v1/auth/register
  // ----------------------------------------------------------------
  fastify.post('/register', {
    config: {
      rateLimit: {
        max: 20,
        timeWindow: '1 minute'
      }
    },
    schema: {
      description: 'Register a new user',
      tags: ['auth'],
      body: { $ref: 'authRegister#' }
    }
  }, authController.register);

  // ----------------------------------------------------------------
  // POST /api/v1/auth/login
  // ----------------------------------------------------------------
  fastify.post('/login', {
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '1 minute'
      }
    },
    schema: {
      description: 'User login',
      tags: ['auth'],
      body: { $ref: 'authLogin#' }
    }
  }, authController.login);

  // ----------------------------------------------------------------
  // POST /api/v1/auth/verifyOtp
  // ----------------------------------------------------------------
  fastify.post('/verifyOtp', {
    config: {
      rateLimit: {
        max: 10,
        timeWindow: '1 minute'
      }
    },
    schema: {
      description: 'Verify email OTP',
      tags: ['auth'],
      body: { $ref: 'authVerifyOtp#' }
    }
  }, authController.verifyOtp);

  // ----------------------------------------------------------------
  // POST /api/v1/auth/resendOtp
  // ----------------------------------------------------------------
  fastify.post('/resendOtp', {
    config: {
      rateLimit: {
        max: 3,
        timeWindow: '1 hour'
      }
    },
    schema: {
      description: 'Resend OTP verification code',
      tags: ['auth'],
      body: { $ref: 'authResendOtp#' }
    }
  }, authController.resendOtp);

  // ----------------------------------------------------------------
  // POST /api/v1/auth/forgot-password
  // ----------------------------------------------------------------
  fastify.post('/forgot-password', {
    config: {
      rateLimit: {
        max: 3,
        timeWindow: '1 hour'
      }
    },
    schema: {
      description: 'Request a password reset email',
      tags: ['auth'],
      body: { $ref: 'authForgotPassword#' }
    }
  }, authController.forgotPassword);

  // ----------------------------------------------------------------
  // POST /api/v1/auth/reset-password
  // ----------------------------------------------------------------
  fastify.post('/reset-password', {
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '1 hour'
      }
    },
    schema: {
      description: 'Complete a password reset',
      tags: ['auth'],
      body: { $ref: 'authResetPassword#' }
    }
  }, authController.resetPassword);

  // ----------------------------------------------------------------
  // POST /api/v1/auth/refresh
  // ----------------------------------------------------------------
  fastify.post('/refresh', {
    schema: {
      description: 'Refresh access token using refresh token (cookie or body). '
        + 'Send the refresh token either in the request body as { refreshToken } '
        + 'or via the HttpOnly refresh_token cookie set at login.',
      tags: ['auth'],
      // Body is optional — browser clients send the token via cookie.
      // Ajv would reject a missing body if type:'object' were required, so we
      // allow null/undefined with the nullable union.
      body: {
        oneOf: [
          {
            type: 'object',
            properties: {
              refreshToken: { type: 'string' }
            },
            additionalProperties: false
          },
          { type: 'null' }
        ]
      }
    }
  }, authController.refresh);

  // ----------------------------------------------------------------
  // POST /api/v1/auth/logout  (auth required — enforced by global authHook)
  // ----------------------------------------------------------------
  fastify.post('/logout', {
    schema: {
      description: 'Logout — blocklists the access token and refresh token. '
        + 'The refresh token is read from the HttpOnly cookie (preferred) or from the request body.',
      tags: ['auth'],
      security: [{ bearerAuth: [] }],
      // Optional body — non-browser clients can pass refreshToken explicitly
      body: {
        oneOf: [
          {
            type: 'object',
            properties: {
              refreshToken: { type: 'string' }
            },
            additionalProperties: false
          },
          { type: 'null' }
        ]
      }
    }
  }, authController.logout);
};

module.exports = authRoutes;
