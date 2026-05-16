'use strict';

const { createBaseRepository } = require('./index');
const { cache } = require('../config/cache.config');
const { logger } = require('../utils/logger');

const createCertificateRepository = (container) => {
  const { masterModels } = container.resolve('models');
  const { getDatabase } = container.resolve('database');
  const Certificate = masterModels.Certificate;

  const baseRepository = createBaseRepository(Certificate, getDatabase);

  return {
    ...baseRepository,

    /**
     * Public lookup by the human-readable certificate_id (e.g. HPDC-ESG-2026-001).
     * Cache key: certificate:certid:<certificateId>, TTL 1h.
     */
    async findByCertificateId(certificateId) {
      const cacheKey = `certificate:certid:${certificateId}`;
      const cached = await cache.get(cacheKey);
      if (cached) {
        logger.debug(`Cache hit for certificate_id: ${certificateId}`);
        return Certificate.build(cached, { isNewRecord: false });
      }

      const db = getDatabase('read');
      const cert = await db.models.Certificate.findOne({
        where: { certificate_id: certificateId }
      });

      if (cert) {
        await cache.set(cacheKey, cert.toJSON(), 3600);
      }

      return cert;
    },

    /**
     * All certificates linked to a given user (company portal).
     * No cache — small per-user list, invalidation would be complex.
     */
    async findByCompanyUserId(userId, options = {}) {
      const db = getDatabase('read');
      const { page = 1, limit = 20 } = options;
      const offset = (page - 1) * limit;

      return db.models.Certificate.findAndCountAll({
        where: { company_user_id: userId },
        order: [['created_at', 'DESC']],
        limit,
        offset
      });
    },

    /**
     * Paginated, filtered registry search.
     * q        — matches company_name ILIKE
     * status   — exact match on the ENUM column
     * country  — matches trailing segment of location (last part after the final comma)
     * from/to  — filter on issue_date range
     * page/limit — pagination
     */
    async searchPaginated({ q, status, country, from, to, page = 1, limit = 20 } = {}) {
      const { Op } = require('sequelize');
      const db = getDatabase('read');

      const where = {};

      if (q) {
        where.company_name = { [Op.iLike]: `%${q}%` };
      }

      if (status && ['valid', 'expired', 'suspended'].includes(status)) {
        where.status = status;
      }

      if (country) {
        // location stores "City, Country" — match country as the trailing segment
        where.location = { [Op.iLike]: `%${country}` };
      }

      if (from) {
        where.issue_date = where.issue_date || {};
        where.issue_date[Op.gte] = from;
      }

      if (to) {
        where.issue_date = where.issue_date || {};
        where.issue_date[Op.lte] = to;
      }

      const offset = (page - 1) * limit;

      const result = await db.models.Certificate.findAndCountAll({
        where,
        order: [['created_at', 'DESC']],
        limit: parseInt(limit),
        offset
      });

      return {
        rows: result.rows,
        count: result.count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(result.count / parseInt(limit))
      };
    },

    /**
     * Aggregate status counts for the stats/summary endpoint.
     * Returns { total, valid, expired, suspended } — all 4 keys present even if zero.
     */
    async getStatsSummary() {
      const db = getDatabase('read');
      const { QueryTypes } = require('sequelize');

      const rows = await db.query(
        `SELECT status, COUNT(*) AS count FROM certificates GROUP BY status`,
        { type: QueryTypes.SELECT }
      );

      const summary = { total: 0, valid: 0, expired: 0, suspended: 0 };
      for (const row of rows) {
        const cnt = parseInt(row.count, 10);
        summary[row.status] = cnt;
        summary.total += cnt;
      }
      return summary;
    },

    /**
     * Generate the next certificate_id using a per-year Postgres sequence.
     * The sequence is created lazily on the first call for a given year.
     * Returns a string like "HPDC-ESG-2026-001".
     */
    async nextCertificateId() {
      const db = getDatabase('create'); // write connection — sequence manipulation is a write
      const { QueryTypes } = require('sequelize');

      const year = new Date().getFullYear();
      const seqName = `certificate_number_seq_${year}`;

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
      return `HPDC-ESG-${year}-${padded}`;
    }
  };
};

module.exports = { createCertificateRepository };
