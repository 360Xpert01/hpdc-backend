'use strict';

const { logger } = require('../utils/logger');
const { HTTP_STATUS } = require('../utils/constants');

const createCertificateMediator = (container) => {
  const certificateService = container.resolve('certificateService');

  const envelope = (data, message, extra = {}) => ({
    success: true,
    data,
    message,
    ...extra
  });

  const mapError = (error) => {
    const status = error.statusCode || error.status || HTTP_STATUS.INTERNAL_SERVER_ERROR;
    const mapped = new Error(error.message);
    mapped.statusCode = status;
    mapped.status = status;
    return mapped;
  };

  return {
    /**
     * Public registry list with filters and pagination.
     */
    async listPublic(query = {}) {
      try {
        const { q, status, country, from, to, page = 1, limit = 20 } = query;
        const result = await certificateService.listPublic({ q, status, country, from, to, page, limit });
        return {
          success: true,
          data: result.rows.map(r => (r.toJSON ? r.toJSON() : r)),
          pagination: {
            page: result.page,
            limit: result.limit,
            total: result.count,
            totalPages: result.totalPages
          }
        };
      } catch (err) {
        logger.error('certificateMediator.listPublic failed: ' + err.message);
        throw mapError(err);
      }
    },

    /**
     * Public: get a single certificate by its public certificate_id.
     */
    async getById(certificateId) {
      try {
        const cert = await certificateService.getById(certificateId);
        return envelope(cert.toJSON ? cert.toJSON() : cert, 'Certificate retrieved');
      } catch (err) {
        logger.error('certificateMediator.getById failed: ' + err.message);
        throw mapError(err);
      }
    },

    /**
     * Public: aggregate status counts.
     */
    async getStats() {
      try {
        const stats = await certificateService.getStats();
        return envelope(stats, 'Stats retrieved');
      } catch (err) {
        logger.error('certificateMediator.getStats failed: ' + err.message);
        throw mapError(err);
      }
    },

    /**
     * Admin: create a certificate.
     * companyUserId is extracted from the body (admin can link to a specific user).
     * @param {object} body
     * @param {number|null} [adminUserId=null] - actor for audit log
     */
    async create(body, adminUserId = null) {
      try {
        const cert = await certificateService.create(body, { generateId: true, adminUserId });
        return envelope(cert.toJSON ? cert.toJSON() : cert, 'Certificate created');
      } catch (err) {
        logger.error('certificateMediator.create failed: ' + err.message);
        throw mapError(err);
      }
    },

    /**
     * Admin: update a certificate.
     * @param {string} certificateId
     * @param {object} body
     * @param {number|null} [adminUserId=null] - actor for audit log
     */
    async update(certificateId, body, adminUserId = null) {
      try {
        const cert = await certificateService.update(certificateId, body, adminUserId);
        return envelope(cert.toJSON ? cert.toJSON() : cert, 'Certificate updated');
      } catch (err) {
        logger.error('certificateMediator.update failed: ' + err.message);
        throw mapError(err);
      }
    },

    /**
     * Admin manual trigger: run the cert-expiry job on demand.
     */
    async expireOverdueJob() {
      try {
        const result = await certificateService.expireOverdue();
        return envelope(result, `Cert-expiry job complete: ${result.expiredCount} certificate(s) expired`);
      } catch (err) {
        logger.error('certificateMediator.expireOverdueJob failed: ' + err.message);
        throw mapError(err);
      }
    }
  };
};

module.exports = { createCertificateMediator };
