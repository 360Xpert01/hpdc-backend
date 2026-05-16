'use strict';

const { logger, auditLog } = require('../utils/logger');

// Fields that are safe to set via the onboarding endpoint
const ONBOARDING_WHITELIST = new Set([
  'account_type',
  'company_name',
  'phone',
  'country',
  'sector',
  'job_title',
  'reason_for_esg',
  'company_registration_number',
  'number_of_employees',
  'website',
  'contact_person_name'
]);

// camelCase → snake_case aliases accepted from the API body
const CAMEL_TO_SNAKE = {
  accountType: 'account_type',
  companyName: 'company_name',
  jobTitle: 'job_title',
  reasonForEsg: 'reason_for_esg',
  companyRegistrationNumber: 'company_registration_number',
  numberOfEmployees: 'number_of_employees',
  contactPersonName: 'contact_person_name'
};

const createUserService = (container) => {
  const userRepository = container.resolve('userRepository');

  // certificateService is resolved lazily because the DI loader registers
  // repositories and services in alphabetical order — certificate might not
  // yet be registered when userService is first constructed. Lazy resolve
  // defers the lookup until the first actual call.
  let _certificateService;
  const getCertificateService = () => {
    if (!_certificateService) {
      try {
        _certificateService = container.resolve('certificateService');
      } catch (_) {
        // Phase 3 not yet loaded or unavailable — return null; caller handles
      }
    }
    return _certificateService;
  };

  return {
    /**
     * Return the current user's profile, stripping sensitive fields.
     */
    async getMe(userId) {
      const user = await userRepository.findById(userId);
      if (!user) {
        const err = new Error('User not found');
        err.statusCode = 404;
        throw err;
      }
      return this._safeUser(user.toJSON ? user.toJSON() : user);
    },

    /**
     * Update onboarding fields — mass-assignment guarded.
     */
    async completeOnboarding(userId, rawData) {
      // Normalise camelCase keys to snake_case
      const normalised = {};
      for (const [key, value] of Object.entries(rawData)) {
        const snakeKey = CAMEL_TO_SNAKE[key] || key;
        normalised[snakeKey] = value;
      }

      // Whitelist filter — silently drop any key not in the whitelist
      const safe = {};
      for (const [key, value] of Object.entries(normalised)) {
        if (ONBOARDING_WHITELIST.has(key)) {
          safe[key] = value;
        } else {
          logger.warn(`userService.completeOnboarding: mass-assignment blocked field "${key}"`);
        }
      }

      if (Object.keys(safe).length === 0) {
        const err = new Error('No valid onboarding fields provided');
        err.statusCode = 400;
        throw err;
      }

      safe.onboarding_completed = true;
      const updated = await userRepository.update(userId, safe);
      return this._safeUser(updated.toJSON ? updated.toJSON() : updated);
    },

    /**
     * Get certificates for the current user.
     * Delegates to certificateService.listForCompany (Phase 3).
     */
    async getMyCertificates(userId, { page = 1, limit = 20 } = {}) {
      const certService = getCertificateService();
      if (!certService) {
        // Certificate module not loaded yet — return empty result
        return { rows: [], count: 0, page: 1, limit: 20, totalPages: 0 };
      }
      return certService.listForCompany(userId, { page, limit });
    },

    /**
     * Admin: list users with pagination and optional search.
     */
    async listUsers({ page = 1, limit = 20, q } = {}) {
      const { Op } = require('sequelize');
      const conditions = {};

      if (q) {
        conditions[Op.or] = [
          { email: { [Op.iLike]: `%${q}%` } },
          { company_name: { [Op.iLike]: `%${q}%` } }
        ];
      }

      const result = await userRepository.findAndCountAll(conditions, {
        page: parseInt(page),
        limit: parseInt(limit),
        order: [['created_at', 'DESC']],
        attributes: {
          exclude: ['password_hash', 'failed_login_attempts', 'locked_until', 'token_version']
        }
      });

      return {
        users: result.rows,
        total: result.count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(result.count / parseInt(limit))
      };
    },

    /**
     * Admin: update a user's role.
     * @param {number|string} userId - target user ID
     * @param {string} role - new role value
     * @param {number|null} adminUserId - the admin performing the action (for audit log)
     */
    async updateRole(userId, role, adminUserId = null) {
      const user = await userRepository.findById(parseInt(userId));
      if (!user) {
        const err = new Error('User not found');
        err.statusCode = 404;
        throw err;
      }

      const previousRole = user.role;
      const updated = await userRepository.update(parseInt(userId), { role });

      auditLog('role_change', adminUserId, 'user', parseInt(userId), { from: previousRole, to: role });

      return this._safeUser(updated.toJSON ? updated.toJSON() : updated);
    },

    _safeUser(user) {
      const {
        password_hash,
        failed_login_attempts,
        locked_until,
        token_version,
        ...safe
      } = user;
      return safe;
    }
  };
};

module.exports = { createUserService };
