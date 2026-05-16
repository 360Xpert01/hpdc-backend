'use strict';

const { requireRole } = require('../../../hooks/auth.hook');
const userController = require('../controllers/user.controller');

const usersRoutes = async (fastify) => {
  // ------------------------------------------------------------------
  // GET /api/v1/users/me
  // ------------------------------------------------------------------
  fastify.get('/me', {
    schema: {
      description: 'Get current user profile',
      tags: ['users'],
      security: [{ bearerAuth: [] }]
    }
  }, userController.getMe);

  // ------------------------------------------------------------------
  // PATCH /api/v1/users/me/onboarding
  // ------------------------------------------------------------------
  fastify.patch('/me/onboarding', {
    schema: {
      description: 'Complete onboarding profile (whitelisted fields only)',
      tags: ['users'],
      security: [{ bearerAuth: [] }],
      body: { $ref: 'userOnboarding#' }
    }
  }, userController.completeOnboarding);

  // ------------------------------------------------------------------
  // GET /api/v1/users/me/certificates
  // ------------------------------------------------------------------
  fastify.get('/me/certificates', {
    schema: {
      description: 'List certificates belonging to the current user',
      tags: ['users'],
      security: [{ bearerAuth: [] }]
    }
  }, userController.getMyCertificates);

  // ------------------------------------------------------------------
  // GET /api/v1/users  (admin)
  // ------------------------------------------------------------------
  fastify.get('/', {
    preHandler: [requireRole('admin')],
    schema: {
      description: 'List all users (admin only)',
      tags: ['users'],
      security: [{ bearerAuth: [] }],
      querystring: { $ref: 'userListQuery#' }
    }
  }, userController.listUsers);

  // ------------------------------------------------------------------
  // PATCH /api/v1/users/:id/role  (admin)
  // ------------------------------------------------------------------
  fastify.patch('/:id/role', {
    preHandler: [requireRole('admin')],
    schema: {
      description: 'Update a user\'s role (admin only)',
      tags: ['users'],
      security: [{ bearerAuth: [] }],
      params: {
        type: 'object',
        required: ['id'],
        properties: {
          // URL params arrive as strings; validate as numeric string, coerce in controller
          id: { type: 'string', pattern: '^[1-9][0-9]*$' }
        }
      },
      body: { $ref: 'userRoleUpdate#' }
    }
  }, userController.updateRole);
};

module.exports = usersRoutes;
