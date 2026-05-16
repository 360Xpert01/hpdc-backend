'use strict';

const { createBaseRepository } = require('./index');
const { logger } = require('../utils/logger');

const createApplicationRepository = (container) => {
  const { masterModels } = container.resolve('models');
  const { getDatabase } = container.resolve('database');
  const Application = masterModels.Application;

  const baseRepository = createBaseRepository(Application, getDatabase);

  return {
    ...baseRepository,

    /**
     * Applications for a given user, ordered by created_at DESC, with pagination.
     */
    async findByUserId(userId, { page = 1, limit = 20 } = {}) {
      const db = getDatabase('read');
      const offset = (page - 1) * limit;

      return db.models.Application.findAndCountAll({
        where: { user_id: userId },
        order: [['created_at', 'DESC']],
        limit: parseInt(limit),
        offset
      });
    },

    /**
     * Admin: paginated list of all applications, optionally filtered by stage.
     */
    async findAllPaginated({ stage, page = 1, limit = 20 } = {}) {
      const db = getDatabase('read');
      const where = {};

      if (stage) {
        where.stage = stage;
      }

      const offset = (page - 1) * limit;

      return db.models.Application.findAndCountAll({
        where,
        order: [['created_at', 'DESC']],
        limit: parseInt(limit),
        offset
      });
    },

    /**
     * Generate the next application_number using a per-year Postgres sequence.
     * The sequence is created lazily on the first call for a given year.
     * Returns a string like "APP-2026-001".
     */
    async nextApplicationNumber() {
      const db = getDatabase('create');
      const { QueryTypes } = require('sequelize');

      const year = new Date().getFullYear();
      const seqName = `application_number_seq_${year}`;

      // Lazy-create the sequence for this year
      await db.query(
        `DO $$ BEGIN
           CREATE SEQUENCE IF NOT EXISTS ${seqName} START 1;
         END $$;`,
        { type: QueryTypes.RAW }
      );

      const [{ n }] = await db.query(
        `SELECT nextval('${seqName}') AS n`,
        { type: QueryTypes.SELECT }
      );

      const padded = String(n).padStart(3, '0');
      return `APP-${year}-${padded}`;
    }
  };
};

module.exports = { createApplicationRepository };
