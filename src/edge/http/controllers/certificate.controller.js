'use strict';

const { logger } = require('../../../utils/logger');
const { HTTP_STATUS } = require('../../../utils/constants');

const certificateController = {
  /**
   * GET /api/v1/certificate  — public
   */
  async list(request, reply) {
    try {
      const certificateMediator = request.server.container.resolve('certificateMediator');
      const result = await certificateMediator.listPublic(request.query);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('certificate.list failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * GET /api/v1/certificate/stats/summary  — public
   */
  async stats(request, reply) {
    try {
      const certificateMediator = request.server.container.resolve('certificateMediator');
      const result = await certificateMediator.getStats();
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('certificate.stats failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * GET /api/v1/certificate/:certificateId  — public
   */
  async getById(request, reply) {
    try {
      const { certificateId } = request.params;
      const certificateMediator = request.server.container.resolve('certificateMediator');
      const result = await certificateMediator.getById(certificateId);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('certificate.getById failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * POST /api/v1/certificate  — admin only
   */
  async create(request, reply) {
    try {
      const certificateMediator = request.server.container.resolve('certificateMediator');
      const result = await certificateMediator.create(request.body, request.user?.id || null);
      return reply.code(HTTP_STATUS.CREATED).send(result);
    } catch (error) {
      logger.error('certificate.create failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * PATCH /api/v1/certificate/:certificateId  — admin only
   */
  async update(request, reply) {
    try {
      const { certificateId } = request.params;
      const certificateMediator = request.server.container.resolve('certificateMediator');
      const result = await certificateMediator.update(certificateId, request.body, request.user?.id || null);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('certificate.update failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * POST /api/v1/certificate/admin/jobs/expire-overdue  — admin only
   * Manual trigger for the daily cert-expiry background job.
   */
  async expireOverdueJob(request, reply) {
    try {
      const certificateMediator = request.server.container.resolve('certificateMediator');
      const result = await certificateMediator.expireOverdueJob();
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('certificate.expireOverdueJob failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  }
};

module.exports = certificateController;
