'use strict';

const { logger } = require('../../../utils/logger');
const { HTTP_STATUS } = require('../../../utils/constants');

const applicationController = {
  /**
   * POST /api/v1/application  — authenticated
   */
  async submit(request, reply) {
    try {
      const applicationMediator = request.server.container.resolve('applicationMediator');
      const result = await applicationMediator.submit(request.user.id, request.body);
      return reply.code(HTTP_STATUS.CREATED).send(result);
    } catch (error) {
      logger.error('application.submit failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * GET /api/v1/application/my  — authenticated
   */
  async listMy(request, reply) {
    try {
      const applicationMediator = request.server.container.resolve('applicationMediator');
      const result = await applicationMediator.listForUser(request.user.id, request.query);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('application.listMy failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * GET /api/v1/application  — admin only
   */
  async listAll(request, reply) {
    try {
      const applicationMediator = request.server.container.resolve('applicationMediator');
      const result = await applicationMediator.listAll(request.query);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('application.listAll failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * PATCH /api/v1/application/:id/stage  — admin only
   */
  async updateStage(request, reply) {
    try {
      const { id } = request.params;
      const applicationMediator = request.server.container.resolve('applicationMediator');
      const result = await applicationMediator.updateStage(id, request.body, request.user?.id || null);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('application.updateStage failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  }
};

module.exports = applicationController;
