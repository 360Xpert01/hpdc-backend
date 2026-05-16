'use strict';

const { logger, auditLog } = require('../utils/logger');
const { publishToRabbit } = require('../config/queue.config');
const { cache } = require('../config/cache.config');

const CERT_ID_REGEX = /^HPDC-ESG-\d{4}-\d{3}$/;
const MAX_ID_RETRIES = 5;

// Fields that an admin may set on create but that must never come from the client
// on the certificate_id or status (status defaults to 'valid').
const PROTECTED_CREATE_FIELDS = new Set(['certificate_id', 'id', 'created_at', 'updated_at']);

const PROTECTED_UPDATE_FIELDS = new Set(['certificate_id', 'id', 'created_at', 'updated_at']);

const createCertificateService = (container) => {
  const certificateRepository = container.resolve('certificateRepository');
  const { getDatabase } = container.resolve('database');

  return {
    /**
     * Public registry list with filters and pagination.
     */
    async listPublic({ q, status, country, from, to, page = 1, limit = 20 } = {}) {
      const safeLimit = Math.min(parseInt(limit) || 20, 100);
      return certificateRepository.searchPaginated({ q, status, country, from, to, page, limit: safeLimit });
    },

    /**
     * Public: get a certificate by its public certificate_id (e.g. HPDC-ESG-2026-001).
     * Returns the raw Sequelize instance — caller formats the envelope.
     */
    async getById(certificateId) {
      const cert = await certificateRepository.findByCertificateId(certificateId);
      if (!cert) {
        const err = new Error('Certificate not found');
        err.statusCode = 404;
        throw err;
      }
      return cert;
    },

    /**
     * Public: aggregate status counts.
     */
    async getStats() {
      return certificateRepository.getStatsSummary();
    },

    /**
     * Company portal: list certs owned by a user.
     */
    async listForCompany(userId, { page = 1, limit = 20 } = {}) {
      const result = await certificateRepository.findByCompanyUserId(userId, { page, limit });
      return {
        rows: result.rows,
        count: result.count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(result.count / parseInt(limit))
      };
    },

    /**
     * Admin: create a new certificate.
     * When opts.generateId is true (default), generates server-side certificate_id.
     * When opts.generateId is false, accepts a provided certificate_id (used by seeders).
     * @param {object} data - certificate fields
     * @param {object} opts
     * @param {boolean} [opts.generateId=true]
     * @param {number|null} [opts.adminUserId=null] - actor for audit log
     */
    async create(data, opts = { generateId: true }) {
      // Strip any protected fields the client might have sent
      const safe = {};
      for (const [k, v] of Object.entries(data)) {
        if (!PROTECTED_CREATE_FIELDS.has(k)) {
          safe[k] = v;
        }
      }

      // Status defaults to 'valid' — client cannot set it on create
      safe.status = 'valid';

      if (opts.generateId === false) {
        // Seeder path — accept the provided certificate_id
        if (!data.certificate_id) {
          const err = new Error('certificate_id is required when generateId is false');
          err.statusCode = 400;
          throw err;
        }
        if (!CERT_ID_REGEX.test(data.certificate_id)) {
          const err = new Error(`Invalid certificate_id format: ${data.certificate_id}`);
          err.statusCode = 400;
          throw err;
        }
        safe.certificate_id = data.certificate_id;
        // Seeder may also set status explicitly
        if (data.status && ['valid', 'expired', 'suspended'].includes(data.status)) {
          safe.status = data.status;
        }
        const seededCert = await certificateRepository.create(safe);
        auditLog('certificate_issued', opts.adminUserId || null, 'certificate', seededCert.id, { certificate_id: seededCert.certificate_id });
        return seededCert;
      }

      // Normal path — generate server-side with retry on uniqueness conflict
      for (let attempt = 1; attempt <= MAX_ID_RETRIES; attempt++) {
        const certId = await certificateRepository.nextCertificateId();

        // Defense-in-depth: validate format even though we generated it
        if (!CERT_ID_REGEX.test(certId)) {
          logger.error(`Generated cert ID failed regex check: ${certId}`);
          const err = new Error('Internal error generating certificate ID');
          err.statusCode = 500;
          throw err;
        }

        safe.certificate_id = certId;

        try {
          const created = await certificateRepository.create(safe);
          logger.info(`Certificate created: ${created.certificate_id}`);
          auditLog('certificate_issued', opts.adminUserId || null, 'certificate', created.id, { certificate_id: created.certificate_id });
          return created;
        } catch (dbErr) {
          // Postgres unique violation code
          if (dbErr.name === 'SequelizeUniqueConstraintError') {
            logger.warn(`Certificate ID collision on attempt ${attempt}: ${certId}`);
            if (attempt === MAX_ID_RETRIES) {
              const err = new Error('Failed to generate a unique certificate ID after max retries');
              err.statusCode = 500;
              throw err;
            }
            // Let the loop increment the sequence and retry
            continue;
          }
          throw dbErr;
        }
      }
    },

    /**
     * Admin: update certificate fields. certificate_id is immutable.
     * @param {string} certificateId - public certificate ID (e.g. HPDC-ESG-2026-001)
     * @param {object} data - fields to update
     * @param {number|null} [adminUserId=null] - actor for audit log
     */
    async update(certificateId, data, adminUserId = null) {
      // Find the cert first (throws 404 if not found)
      const cert = await this.getById(certificateId);

      // Strip protected fields
      const safe = {};
      for (const [k, v] of Object.entries(data)) {
        if (!PROTECTED_UPDATE_FIELDS.has(k)) {
          safe[k] = v;
        }
      }

      if (Object.keys(safe).length === 0) {
        const err = new Error('No valid fields provided for update');
        err.statusCode = 400;
        throw err;
      }

      const updated = await certificateRepository.update(cert.id, safe);
      auditLog('certificate_update', adminUserId, 'certificate', cert.id, { changes: safe });
      return updated;
    },

    /**
     * Daily expiry job: flip status to 'expired' for every cert whose
     * expiry_date is in the past and whose current status is 'valid'.
     *
     * Uses a raw UPDATE … RETURNING so we can:
     *   1. Do it in a single round-trip (no SELECT then UPDATE loop).
     *   2. Get back the affected rows for cache invalidation and event publishing.
     *
     * Idempotent: certs already 'expired' or 'suspended' are untouched.
     */
    async expireOverdue() {
      const db = getDatabase('write');
      const { QueryTypes } = require('sequelize');

      // Postgres: UPDATE … RETURNING is a single atomic statement.
      // Sequelize raw query with QueryTypes.SELECT so that the RETURNING
      // rows come back as plain objects (QueryTypes.UPDATE returns [rows, metadata]
      // where rows is the count in most dialects — unreliable with RETURNING).
      const rows = await db.query(
        `UPDATE certificates
           SET status = 'expired', updated_at = NOW()
           WHERE expiry_date < CURRENT_DATE
             AND status = 'valid'
         RETURNING id, certificate_id, company_user_id`,
        { type: QueryTypes.SELECT }
      );

      logger.info(`[expireOverdue] Expired ${rows.length} certificate(s)`);

      // Invalidate cache for each affected cert by its public certificate_id.
      // The broad deletePattern call that follows wipes the model-level list cache.
      for (const row of rows) {
        await cache.delete(`certificate:certid:${row.certificate_id}`);
      }

      // Wipe all list/stats caches for the certificate model
      await certificateRepository.invalidateCache();

      // Publish a domain event per expired cert so downstream consumers
      // (e.g. email notification workers) can react.
      for (const row of rows) {
        try {
          await publishToRabbit('events', 'certificate.expired', {
            certificateId: row.certificate_id,
            companyUserId: row.company_user_id,
            timestamp: new Date().toISOString()
          });
        } catch (rabbitErr) {
          // Log but do not fail the job — the status flip already succeeded.
          logger.error(`[expireOverdue] Failed to publish event for ${row.certificate_id}: ${rabbitErr.message}`);
        }
      }

      return { expiredCount: rows.length, certificates: rows };
    }
  };
};

module.exports = { createCertificateService };
