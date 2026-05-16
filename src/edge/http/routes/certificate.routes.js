'use strict';

const { requireRole, optionalAuth } = require('../../../hooks/auth.hook');
const certificateController = require('../controllers/certificate.controller');

const certificateRoutes = async (fastify) => {
  // ------------------------------------------------------------------
  // GET /api/v1/certificate  — public (with optional auth for future use)
  // ------------------------------------------------------------------
  fastify.get('/', {
    schema: {
      description: 'List certificates from the public registry (paginated, filterable)',
      tags: ['certificate'],
      querystring: { $ref: 'certificateListQuery#' }
    }
  }, certificateController.list);

  // ------------------------------------------------------------------
  // GET /api/v1/certificate/stats/summary  — public
  // IMPORTANT: this must be registered BEFORE /:certificateId so Fastify
  // matches the literal path "stats/summary" before the param wildcard.
  // ------------------------------------------------------------------
  fastify.get('/stats/summary', {
    schema: {
      description: 'Get aggregate certificate status counts',
      tags: ['certificate']
    }
  }, certificateController.stats);

  // ------------------------------------------------------------------
  // POST /api/v1/certificate/admin/jobs/expire-overdue  — admin only
  // Manual trigger for the daily cert-expiry background job.
  // MUST be registered before /:certificateId so Fastify does not treat
  // the literal segments "admin" as a cert-ID param.
  // The global authHook skips /api/v1/certificate/* (it is public);
  // authentication + authorisation are enforced here via optionalAuth +
  // requireRole so only admins with a valid JWT can call this.
  // ------------------------------------------------------------------
  fastify.post('/admin/jobs/expire-overdue', {
    preHandler: [optionalAuth, requireRole('admin')],
    schema: {
      description: 'Manually trigger the cert-expiry job (admin only)',
      tags: ['certificate'],
      security: [{ bearerAuth: [] }]
    }
  }, certificateController.expireOverdueJob);

  // ------------------------------------------------------------------
  // GET /api/v1/certificate/:certificateId  — public
  // ------------------------------------------------------------------
  fastify.get('/:certificateId', {
    schema: {
      description: 'Get a single certificate by its public certificate_id',
      tags: ['certificate'],
      params: { $ref: 'certificateGetParams#' }
    }
  }, certificateController.getById);

  // ------------------------------------------------------------------
  // POST /api/v1/certificate  — admin only
  // optionalAuth runs first so request.user is populated from the token,
  // then requireRole enforces admin access.
  // ------------------------------------------------------------------
  fastify.post('/', {
    preHandler: [optionalAuth, requireRole('admin')],
    schema: {
      description: 'Create a new certificate (admin only)',
      tags: ['certificate'],
      security: [{ bearerAuth: [] }],
      body: { $ref: 'certificateCreate#' }
    }
  }, certificateController.create);

  // ------------------------------------------------------------------
  // PATCH /api/v1/certificate/:certificateId  — admin only
  // ------------------------------------------------------------------
  fastify.patch('/:certificateId', {
    preHandler: [optionalAuth, requireRole('admin')],
    schema: {
      description: 'Update a certificate (admin only)',
      tags: ['certificate'],
      security: [{ bearerAuth: [] }],
      params: { $ref: 'certificateGetParams#' },
      body: { $ref: 'certificateUpdate#' }
    }
  }, certificateController.update);
};

module.exports = certificateRoutes;
