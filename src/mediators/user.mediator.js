'use strict';

const { logger } = require('../utils/logger');
const { HTTP_STATUS } = require('../utils/constants');

const createUserMediator = (container) => {
  const userService = container.resolve('userService');

  const envelope = (data, message, extra = {}) => ({
    success: true,
    data,
    message,
    ...extra
  });

  const mapError = (error) => {
    const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
    const mapped = new Error(error.message);
    mapped.statusCode = status;
    mapped.status = status;
    return mapped;
  };

  return {
    async getMe(userId) {
      try {
        const user = await userService.getMe(userId);
        return envelope(user, 'Profile retrieved');
      } catch (err) {
        logger.error('userMediator.getMe failed: ' + err.message);
        throw mapError(err);
      }
    },

    async completeOnboarding(userId, data) {
      try {
        const user = await userService.completeOnboarding(userId, data);
        return envelope(user, 'Onboarding completed');
      } catch (err) {
        logger.error('userMediator.completeOnboarding failed: ' + err.message);
        throw mapError(err);
      }
    },

    async getMyCertificates(userId, query = {}) {
      try {
        const result = await userService.getMyCertificates(userId, query);
        // result may be an array (legacy empty stub) or a paginated object
        if (Array.isArray(result)) {
          return envelope(result, 'Certificates retrieved');
        }
        return {
          success: true,
          data: (result.rows || []).map(r => (r.toJSON ? r.toJSON() : r)),
          message: 'Certificates retrieved',
          pagination: {
            page: result.page,
            limit: result.limit,
            total: result.count,
            totalPages: result.totalPages
          }
        };
      } catch (err) {
        logger.error('userMediator.getMyCertificates failed: ' + err.message);
        throw mapError(err);
      }
    },

    async listUsers({ page, limit, q }) {
      try {
        const result = await userService.listUsers({ page, limit, q });
        return {
          success: true,
          data: result.users,
          pagination: {
            page: result.page,
            limit: result.limit,
            total: result.total,
            totalPages: result.totalPages
          }
        };
      } catch (err) {
        logger.error('userMediator.listUsers failed: ' + err.message);
        throw mapError(err);
      }
    },

    async updateRole(userId, role, adminUserId = null) {
      try {
        const user = await userService.updateRole(userId, role, adminUserId);
        return envelope(user, 'Role updated');
      } catch (err) {
        logger.error('userMediator.updateRole failed: ' + err.message);
        throw mapError(err);
      }
    }
  };
};

module.exports = { createUserMediator };
