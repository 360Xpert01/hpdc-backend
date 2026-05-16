'use strict';

const { createBaseRepository } = require('./index');
const { cache } = require('../config/cache.config');
const { logger } = require('../utils/logger');

const createUserRepository = (container) => {
  const { masterModels } = container.resolve('models');
  const { getDatabase } = container.resolve('database');
  const User = masterModels.User;

  const baseRepository = createBaseRepository(User, getDatabase);

  return {
    ...baseRepository,

    /**
     * Case-insensitive email lookup. Cache key: user:email:<lowercase>.
     */
    async findByEmail(email) {
      const normalised = email.toLowerCase();
      const cacheKey = `user:email:${normalised}`;

      const cached = await cache.get(cacheKey);
      if (cached) {
        logger.debug(`Cache hit for user email: ${normalised}`);
        return User.build(cached, { isNewRecord: false });
      }

      const db = getDatabase('read');
      const { Op } = require('sequelize');
      const user = await db.models.User.findOne({
        where: { email: { [Op.iLike]: normalised } }
      });

      if (user) {
        await cache.set(cacheKey, user.toJSON(), 3600);
      }

      return user;
    },

    /**
     * Atomic increment of failed_login_attempts.
     */
    async incrementFailedAttempts(userId) {
      const db = getDatabase('update');
      await db.models.User.increment('failed_login_attempts', { where: { id: userId } });
      // Invalidate cache so subsequent reads are fresh
      await cache.delete(`user:${userId}`);
      await baseRepository.invalidateCache();
    },

    /**
     * Reset failed_login_attempts to 0.
     */
    async resetFailedAttempts(userId) {
      return baseRepository.update(userId, { failed_login_attempts: 0 });
    },

    /**
     * Lock the account until a given date.
     */
    async lockAccount(userId, untilDate) {
      return baseRepository.update(userId, { locked_until: untilDate });
    },

    /**
     * Mark email as verified right now.
     */
    async setEmailVerified(userId) {
      return baseRepository.update(userId, { email_verified_at: new Date() });
    },

    /**
     * Record a successful login: update last_login_at, reset failed attempts, clear lockout.
     */
    async updateLastLogin(userId) {
      return baseRepository.update(userId, {
        last_login_at: new Date(),
        failed_login_attempts: 0,
        locked_until: null
      });
    },

    /**
     * Bump the token_version column to invalidate all existing refresh tokens.
     */
    async bumpTokenVersion(userId) {
      const db = getDatabase('update');
      await db.models.User.increment('token_version', { where: { id: userId } });
      await cache.delete(`user:${userId}`);
      await baseRepository.invalidateCache();
    }
  };
};

module.exports = { createUserRepository };
