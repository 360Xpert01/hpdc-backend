'use strict';

/**
 * Application scheduler.
 *
 * Uses node-cron (authorized addition per Phase 4 plan) because the
 * rabbitmq_delayed_message_exchange plugin is NOT present in the
 * perpetua-core-dev-rabbitmq-1 container (confirmed 2026-05-16).
 * node-cron is simpler, has no native bindings, and is adequate for a
 * single backend instance.
 *
 * All jobs call service-layer methods — never touching HTTP or RabbitMQ
 * channel internals directly. The service methods handle their own
 * event publishing so the scheduler stays thin.
 */

const cron = require('node-cron');
const { logger } = require('../utils/logger');

/**
 * Start all background jobs.
 *
 * @param {object} container - The DI container (fully loaded).
 * @returns {{ stop: () => void }} - Object with a stop() that halts all tasks.
 */
const startScheduler = (container) => {
  const certificateService = container.resolve('certificateService');
  const tasks = [];

  // ----------------------------------------------------------------
  // Daily cert-expiry job — runs at 02:00 UTC every day.
  // SQL: UPDATE certificates SET status='expired' WHERE expiry_date < CURRENT_DATE AND status='valid'
  // ----------------------------------------------------------------
  const expireTask = cron.schedule('0 2 * * *', async () => {
    logger.info('[scheduler] Starting cert-expiry job');
    try {
      const result = await certificateService.expireOverdue();
      logger.info(`[scheduler] Cert-expiry job complete: ${result.expiredCount} certificate(s) expired`);
    } catch (err) {
      // Swallow so the cron runner doesn't crash — the service already logged detail.
      logger.error(`[scheduler] Cert-expiry job failed: ${err.message}`);
    }
  }, {
    scheduled: true,
    timezone: 'UTC'
  });

  tasks.push(expireTask);

  logger.info('[scheduler] Cert-expiry job scheduled (daily at 02:00 UTC)');

  return {
    stop() {
      for (const task of tasks) {
        task.stop();
      }
      logger.info('[scheduler] All scheduled jobs stopped');
    }
  };
};

module.exports = { startScheduler };
