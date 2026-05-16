'use strict';

const { logger, auditLog } = require('../utils/logger');

// Valid stage values
const VALID_STAGES = [
  'submitted',
  'under_review',
  'assessment_scheduled',
  'assessment_done',
  'approved',
  'certificate_issued',
  'rejected'
];

// Forward-only transition graph.
// Key = current stage; value = set of stages reachable from it.
// 'rejected' is reachable from any non-terminal stage.
const ALLOWED_TRANSITIONS = {
  submitted: new Set(['under_review', 'rejected']),
  under_review: new Set(['assessment_scheduled', 'rejected']),
  assessment_scheduled: new Set(['assessment_done', 'rejected']),
  assessment_done: new Set(['approved', 'rejected']),
  approved: new Set(['certificate_issued', 'rejected']),
  certificate_issued: new Set(), // terminal
  rejected: new Set()            // terminal
};

const TERMINAL_STAGES = new Set(['certificate_issued', 'rejected']);

const createApplicationService = (container) => {
  const applicationRepository = container.resolve('applicationRepository');

  // RabbitMQ publisher — may not be available in all environments; graceful degrade
  let publishToRabbit;
  try {
    ({ publishToRabbit } = container.resolve('queue'));
  } catch (_) {
    publishToRabbit = null;
  }

  return {
    /**
     * Submit a new application. application_number is generated server-side.
     */
    async submit(userId, data) {
      const appNumber = await applicationRepository.nextApplicationNumber();

      const payload = {
        ...data,
        application_number: appNumber,
        user_id: userId,
        stage: 'submitted'
      };

      const created = await applicationRepository.create(payload);
      logger.info(`Application created: ${created.application_number} by user ${userId}`);
      return created;
    },

    /**
     * Company portal: list applications for the current user.
     */
    async listForUser(userId, { page = 1, limit = 20 } = {}) {
      const result = await applicationRepository.findByUserId(userId, { page, limit });
      return {
        rows: result.rows,
        count: result.count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(result.count / parseInt(limit))
      };
    },

    /**
     * Admin: list all applications with optional stage filter.
     */
    async listAll({ stage, page = 1, limit = 20 } = {}) {
      const result = await applicationRepository.findAllPaginated({ stage, page, limit });
      return {
        rows: result.rows,
        count: result.count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(result.count / parseInt(limit))
      };
    },

    /**
     * Admin: advance the stage of an application.
     * Enforces forward-only transitions; 'rejected' is allowed from any non-terminal.
     * Throws 422 on illegal transitions.
     * @param {number|string} id - application ID
     * @param {object} opts
     * @param {string} opts.stage - new stage value
     * @param {string} [opts.stageNotes] - optional notes
     * @param {number|null} [opts.adminUserId=null] - actor for audit log
     */
    async updateStage(id, { stage, stageNotes, adminUserId = null } = {}) {
      if (!VALID_STAGES.includes(stage)) {
        const err = new Error(`Invalid stage: '${stage}'`);
        err.statusCode = 422;
        throw err;
      }

      const app = await applicationRepository.findById(parseInt(id));
      if (!app) {
        const err = new Error('Application not found');
        err.statusCode = 404;
        throw err;
      }

      const currentStage = app.stage;

      // Terminal stages cannot transition to anything
      if (TERMINAL_STAGES.has(currentStage)) {
        const err = new Error(
          `Cannot transition from '${currentStage}' to '${stage}' — stage is terminal`
        );
        err.statusCode = 422;
        throw err;
      }

      const allowed = ALLOWED_TRANSITIONS[currentStage];
      if (!allowed || !allowed.has(stage)) {
        const err = new Error(
          `Cannot transition from '${currentStage}' to '${stage}'`
        );
        err.statusCode = 422;
        throw err;
      }

      const updateData = { stage };
      if (stageNotes !== undefined) {
        updateData.stage_notes = stageNotes;
      }

      const updated = await applicationRepository.update(parseInt(id), updateData);

      auditLog('application_stage_change', adminUserId, 'application', parseInt(id), {
        from: currentStage,
        to: stage,
        notes: stageNotes || null
      });

      // Publish event for downstream consumers (e.g. notification emails)
      if (publishToRabbit) {
        try {
          await publishToRabbit(
            'application.events',
            'application.stage-changed',
            {
              applicationId: id,
              applicationNumber: app.application_number,
              userId: app.user_id,
              previousStage: currentStage,
              newStage: stage,
              stageNotes: stageNotes || null
            }
          );
        } catch (queueErr) {
          // Non-fatal — log and continue
          logger.warn('Failed to publish application.stage-changed event: ' + queueErr.message);
        }
      }

      return updated;
    }
  };
};

module.exports = { createApplicationService };
