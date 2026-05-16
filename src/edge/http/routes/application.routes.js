'use strict';

const { requireRole } = require('../../../hooks/auth.hook');
const applicationController = require('../controllers/application.controller');

const applicationRoutes = async (fastify) => {
  // ------------------------------------------------------------------
  // POST /api/v1/application  — authenticated (any role)
  // ------------------------------------------------------------------
  fastify.post('/', {
    schema: {
      description: 'Submit a new certification application',
      tags: ['application'],
      security: [{ bearerAuth: [] }],
      body: { $ref: 'applicationCreate#' }
    }
  }, applicationController.submit);

  // ------------------------------------------------------------------
  // GET /api/v1/application/my  — authenticated (own applications)
  // IMPORTANT: must be before /:id to avoid param collision.
  // ------------------------------------------------------------------
  fastify.get('/my', {
    schema: {
      description: 'List applications submitted by the current user',
      tags: ['application'],
      security: [{ bearerAuth: [] }],
      querystring: { $ref: 'applicationListQuery#' }
    }
  }, applicationController.listMy);

  // ------------------------------------------------------------------
  // GET /api/v1/application  — admin only
  // ------------------------------------------------------------------
  fastify.get('/', {
    preHandler: [requireRole('admin')],
    schema: {
      description: 'List all applications (admin only)',
      tags: ['application'],
      security: [{ bearerAuth: [] }],
      querystring: { $ref: 'applicationListQuery#' }
    }
  }, applicationController.listAll);

  // ------------------------------------------------------------------
  // PATCH /api/v1/application/:id/stage  — admin only
  // ------------------------------------------------------------------
  fastify.patch('/:id/stage', {
    preHandler: [requireRole('admin')],
    schema: {
      description: 'Advance the stage of an application (admin only)',
      tags: ['application'],
      security: [{ bearerAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', pattern: '^[1-9][0-9]*$' }
        }
      },
      body: { $ref: 'applicationStageUpdate#' }
    }
  }, applicationController.updateStage);
};

module.exports = applicationRoutes;
