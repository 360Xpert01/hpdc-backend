'use strict';

const { logger } = require('../../../utils/logger');
const { HTTP_STATUS } = require('../../../utils/constants');

const userController = {
  /**
   * GET /api/v1/users/me
   */
  async getMe(request, reply) {
    try {
      const userMediator = request.server.container.resolve('userMediator');
      const result = await userMediator.getMe(request.user.id);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('getMe failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * PATCH /api/v1/users/me/onboarding
   */
  async completeOnboarding(request, reply) {
    try {
      const userMediator = request.server.container.resolve('userMediator');
      const result = await userMediator.completeOnboarding(request.user.id, request.body);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('completeOnboarding failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * GET /api/v1/users/me/certificates
   */
  async getMyCertificates(request, reply) {
    try {
      const userMediator = request.server.container.resolve('userMediator');
      const result = await userMediator.getMyCertificates(request.user.id, request.query);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('getMyCertificates failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * GET /api/v1/users  (admin only)
   */
  async listUsers(request, reply) {
    try {
      const { page = 1, limit = 20, q } = request.query;
      const userMediator = request.server.container.resolve('userMediator');
      const result = await userMediator.listUsers({ page, limit, q });
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('listUsers failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  },

  /**
   * PATCH /api/v1/users/:id/role  (admin only)
   */
  async updateRole(request, reply) {
    try {
      const { id } = request.params;
      const { role } = request.body;
      const userMediator = request.server.container.resolve('userMediator');
      const result = await userMediator.updateRole(id, role, request.user?.id || null);
      return reply.code(HTTP_STATUS.OK).send(result);
    } catch (error) {
      logger.error('updateRole failed: ' + error.message);
      const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
      return reply.code(status).send({ success: false, message: error.message });
    }
  }
};

module.exports = userController;
