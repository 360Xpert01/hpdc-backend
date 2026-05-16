'use strict';

const { logger } = require('../utils/logger');
const { HTTP_STATUS } = require('../utils/constants');

const createApplicationMediator = (container) => {
  const applicationService = container.resolve('applicationService');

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
    /**
     * Auth: submit a new application.
     */
    async submit(userId, body) {
      try {
        const app = await applicationService.submit(userId, body);
        return envelope(app.toJSON ? app.toJSON() : app, 'Application submitted');
      } catch (err) {
        logger.error('applicationMediator.submit failed: ' + err.message);
        throw mapError(err);
      }
    },

    /**
     * Auth: list applications for the current user.
     */
    async listForUser(userId, query = {}) {
      try {
        const { page = 1, limit = 20 } = query;
        const result = await applicationService.listForUser(userId, { page, limit });
        return {
          success: true,
          data: result.rows.map(r => (r.toJSON ? r.toJSON() : r)),
          pagination: {
            page: result.page,
            limit: result.limit,
            total: result.count,
            totalPages: result.totalPages
          }
        };
      } catch (err) {
        logger.error('applicationMediator.listForUser failed: ' + err.message);
        throw mapError(err);
      }
    },

    /**
     * Admin: list all applications.
     */
    async listAll(query = {}) {
      try {
        const { stage, page = 1, limit = 20 } = query;
        const result = await applicationService.listAll({ stage, page, limit });
        return {
          success: true,
          data: result.rows.map(r => (r.toJSON ? r.toJSON() : r)),
          pagination: {
            page: result.page,
            limit: result.limit,
            total: result.count,
            totalPages: result.totalPages
          }
        };
      } catch (err) {
        logger.error('applicationMediator.listAll failed: ' + err.message);
        throw mapError(err);
      }
    },

    /**
     * Admin: advance the stage of an application.
     * @param {number|string} id
     * @param {object} body - { stage, stageNotes }
     * @param {number|null} [adminUserId=null] - actor for audit log
     */
    async updateStage(id, body, adminUserId = null) {
      try {
        const app = await applicationService.updateStage(id, { ...body, adminUserId });
        return envelope(app.toJSON ? app.toJSON() : app, 'Stage updated');
      } catch (err) {
        logger.error('applicationMediator.updateStage failed: ' + err.message);
        throw mapError(err);
      }
    }
  };
};

module.exports = { createApplicationMediator };
