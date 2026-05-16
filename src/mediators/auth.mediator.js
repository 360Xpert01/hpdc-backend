'use strict';

const { logger } = require('../utils/logger');
const { HTTP_STATUS } = require('../utils/constants');

const createAuthMediator = (container) => {
  const authService = container.resolve('authService');

  const envelope = (data, message) => ({ success: true, data, message });

  const mapError = (error) => {
    const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
    const mapped = new Error(error.message);
    mapped.statusCode = status;
    mapped.status = status;
    // Propagate machine-readable reason codes (e.g. PASSWORD_RESET_REQUIRED) so
    // the FE can branch on them in the 403/422/etc. response body.
    if (error.reason) mapped.reason = error.reason;
    if (error.code) mapped.code = error.code;
    return mapped;
  };

  return {
    async register(body) {
      try {
        const result = await authService.register(body);
        return envelope(result, 'Registration successful');
      } catch (err) {
        logger.error('authMediator.register failed: ' + err.message);
        throw mapError(err);
      }
    },

    async login(body) {
      try {
        const result = await authService.login(body);
        return envelope(result, 'Login successful');
      } catch (err) {
        logger.error('authMediator.login failed: ' + err.message);
        throw mapError(err);
      }
    },

    async verifyOtp(body) {
      try {
        const result = await authService.verifyOtp(body);
        return envelope(result, 'Email verified successfully');
      } catch (err) {
        logger.error('authMediator.verifyOtp failed: ' + err.message);
        throw mapError(err);
      }
    },

    async resendOtp(body) {
      try {
        const result = await authService.resendOtp(body);
        return envelope(result, 'Verification code sent');
      } catch (err) {
        logger.error('authMediator.resendOtp failed: ' + err.message);
        throw mapError(err);
      }
    },

    async forgotPassword(body) {
      try {
        const result = await authService.forgotPassword(body);
        return envelope(result, result.message);
      } catch (err) {
        logger.error('authMediator.forgotPassword failed: ' + err.message);
        throw mapError(err);
      }
    },

    async resetPassword(body) {
      try {
        const result = await authService.resetPassword(body);
        return envelope(result, 'Password reset successfully');
      } catch (err) {
        logger.error('authMediator.resetPassword failed: ' + err.message);
        throw mapError(err);
      }
    },

    async refresh(body) {
      try {
        const result = await authService.refresh(body);
        return envelope(result, 'Token refreshed');
      } catch (err) {
        logger.error('authMediator.refresh failed: ' + err.message);
        throw mapError(err);
      }
    },

    async logout(tokenMeta) {
      // tokenMeta may contain { accessJti, accessExp, refreshToken, userId }
      try {
        await authService.logout(tokenMeta);
        return null; // 204
      } catch (err) {
        logger.error('authMediator.logout failed: ' + err.message);
        throw mapError(err);
      }
    }
  };
};

module.exports = { createAuthMediator };
