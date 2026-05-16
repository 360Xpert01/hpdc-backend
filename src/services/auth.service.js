'use strict';

const bcrypt = require('bcrypt');
const { v4: uuidv4 } = require('uuid');
const { publishToRabbit } = require('../config/queue.config');
const { cache, getRedis } = require('../config/cache.config');
const { logger, auditLog } = require('../utils/logger');

const BCRYPT_ROUNDS = 12;

// OTP expiry — configurable via env; defaults to 5 minutes.
const OTP_EXPIRATION_MS = parseInt(process.env.OTP_EXPIRATION_MS, 10) || 5 * 60 * 1000;

// Generate a cryptographically random numeric OTP code (6 digits).
// crypto.randomInt(min, max) is half-open [min, max) so this produces
// 100000..999999 inclusive — all six-digit values, no leading-zero codes.
const { randomInt } = require('crypto');
const generateOtpCode = () => String(randomInt(100000, 1000000));

// Generate a cryptographically random hex token for password reset (32 bytes = 64 hex chars)
const generateResetToken = () => {
  const crypto = require('crypto');
  return crypto.randomBytes(32).toString('hex');
};

// Parse JWT expiry string (e.g. "7d", "15m") into seconds
const parseExpiry = (str) => {
  if (!str) return 7 * 24 * 3600;
  const match = str.match(/^(\d+)([smhd])$/);
  if (!match) return parseInt(str) || 3600;
  const [, n, unit] = match;
  const map = { s: 1, m: 60, h: 3600, d: 86400 };
  return parseInt(n) * map[unit];
};

const BLOCKLIST_PREFIX = 'jwt:blocklist';

const createAuthService = (container) => {
  // Eagerly resolve what's already available at load time
  const userRepository = container.resolve('userRepository');
  const { masterModels } = container.resolve('models');
  const EmailVerification = masterModels.EmailVerification;
  const PasswordReset = masterModels.PasswordReset;

  const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '15m';
  const jwtRefreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
  const devSkipEmailVerify = process.env.DEV_SKIP_EMAIL_VERIFY === 'true';
  const blockLoginTillMs = parseInt(process.env.BLOCK_LOGIN_TILL_MS || '900000');

  // Lazy-resolve jwt — it is registered into the container inside createApp() which
  // runs AFTER the DI loader completes. Resolving here (at call time) is safe.
  const getJwt = () => container.resolve('jwt');

  const signAccessToken = (user) =>
    getJwt().sign(
      { sub: user.id, role: user.role, email: user.email, tver: user.token_version || 0, jti: uuidv4() },
      { expiresIn: jwtExpiresIn }
    );

  const signRefreshToken = (user, jti) =>
    getJwt().sign(
      { sub: user.id, jti: jti || uuidv4(), tver: user.token_version || 0 },
      { expiresIn: jwtRefreshExpiresIn }
    );

  const blockJti = async (jti, exp) => {
    const ttl = Math.max(1, exp - Math.floor(Date.now() / 1000));
    const redis = getRedis();
    await redis.set(`${BLOCKLIST_PREFIX}:${jti}`, '1', 'EX', ttl);
  };

  const isJtiBlocked = async (jti) => {
    const redis = getRedis();
    const val = await redis.get(`${BLOCKLIST_PREFIX}:${jti}`);
    return val !== null;
  };

  return {
    /**
     * Register a new user and return tokens.
     */
    async register({ email, password, accountType, ...profile }) {
      // Duplicate email guard
      const existing = await userRepository.findByEmail(email);
      if (existing) {
        const err = new Error('Email already registered');
        err.statusCode = 409;
        throw err;
      }

      const password_hash = await bcrypt.hash(password, BCRYPT_ROUNDS);

      // onboarding_completed is always false at registration — only PATCH /users/me/onboarding
      // may flip this to true once the user has completed the onboarding form.
      const onboarding_completed = false;

      const user = await userRepository.create({
        email: email.toLowerCase(),
        password_hash,
        role: 'company',
        account_type: accountType || 'company',
        onboarding_completed,
        company_name: profile.companyName || profile.company_name || null,
        phone: profile.phone || null,
        country: profile.country || null,
        sector: profile.sector || null,
        job_title: profile.jobTitle || profile.job_title || null,
        reason_for_esg: profile.reasonForEsg || profile.reason_for_esg || null,
        company_registration_number: profile.companyRegistrationNumber || profile.company_registration_number || null,
        number_of_employees: profile.numberOfEmployees || profile.number_of_employees || null,
        website: profile.website || null,
        contact_person_name: profile.contactPersonName || profile.contact_person_name || null
      });

      if (devSkipEmailVerify) {
        await userRepository.setEmailVerified(user.id);
        user.email_verified_at = new Date();
      } else {
        // Create OTP verification record
        const code = generateOtpCode();
        const expiresAt = new Date(Date.now() + OTP_EXPIRATION_MS);
        await EmailVerification.create({ user_id: user.id, code, expires_at: expiresAt });

        // Queue email
        try {
          await publishToRabbit('events', 'notification.send-email', {
            type: 'email-verification',
            to: user.email,
            data: { code }
          });
        } catch (e) {
          logger.warn('Failed to publish email-verification event to RabbitMQ: ' + e.message);
        }
      }

      const jti = uuidv4();
      const accessToken = signAccessToken(user);
      const refreshToken = signRefreshToken(user, jti);

      auditLog('user_register', user.id, 'user', user.id, { email: user.email, accountType });

      const safeUser = this._safeUser(user.toJSON ? user.toJSON() : user);
      return { user: safeUser, accessToken, refreshToken };
    },

    /**
     * Authenticate a user; return tokens on success.
     */
    async login({ email, password }) {
      const user = await userRepository.findByEmail(email);
      if (!user) {
        const err = new Error('Invalid credentials');
        err.statusCode = 401;
        throw err;
      }

      // Lockout check
      if (user.locked_until && user.locked_until > new Date()) {
        const err = new Error(`Account locked until ${user.locked_until.toISOString()}`);
        err.statusCode = 423;
        throw err;
      }

      // Migrated users (no password_hash) or users with the flag set must go
      // through the password-reset flow before they can log in.
      if (user.password_reset_required || !user.password_hash) {
        const err = new Error('Password reset required to continue');
        err.statusCode = 403;
        err.reason = 'PASSWORD_RESET_REQUIRED';
        throw err;
      }

      const passwordOk = await bcrypt.compare(password, user.password_hash || '');
      if (!passwordOk) {
        await userRepository.incrementFailedAttempts(user.id);
        // Re-fetch to get updated count
        const updatedUser = await userRepository.findById(user.id, { skipCache: true });
        const attempts = (updatedUser && updatedUser.failed_login_attempts) || 1;
        if (attempts >= 5) {
          const lockUntil = new Date(Date.now() + blockLoginTillMs);
          await userRepository.lockAccount(user.id, lockUntil);
          auditLog('login_failure', null, 'auth', email, { reason: 'account_locked', attempts });
          const err = new Error(`Account locked until ${lockUntil.toISOString()}`);
          err.statusCode = 423;
          throw err;
        }
        auditLog('login_failure', null, 'auth', email, { reason: 'invalid_credentials', attempts });
        const err = new Error('Invalid credentials');
        err.statusCode = 401;
        throw err;
      }

      // Email verification gate (skip in dev)
      if (!user.email_verified_at && !devSkipEmailVerify) {
        const err = new Error('Email not verified');
        err.statusCode = 403;
        throw err;
      }

      await userRepository.resetFailedAttempts(user.id);
      await userRepository.updateLastLogin(user.id);

      // Re-fetch to get fresh token_version
      const freshUser = await userRepository.findById(user.id, { skipCache: true });

      const jti = uuidv4();
      const accessToken = signAccessToken(freshUser);
      const refreshToken = signRefreshToken(freshUser, jti);

      auditLog('login_success', freshUser.id, 'auth', freshUser.id);

      const safeUser = this._safeUser(freshUser.toJSON ? freshUser.toJSON() : freshUser);
      return { user: safeUser, accessToken, refreshToken };
    },

    /**
     * Verify an OTP code for a user. userId comes from the body (see design note below).
     */
    async verifyOtp({ userId, code }) {
      const record = await EmailVerification.findOne({
        where: { user_id: userId, used_at: null },
        order: [['created_at', 'DESC']],
        limit: 1
      });

      if (!record) {
        const err = new Error('No active verification code');
        err.statusCode = 400;
        throw err;
      }

      if (record.expires_at < new Date()) {
        const err = new Error('Code expired — request a new one');
        err.statusCode = 400;
        throw err;
      }

      if (record.code !== String(code)) {
        const err = new Error('Invalid code');
        err.statusCode = 400;
        throw err;
      }

      await record.update({ used_at: new Date() });
      await userRepository.setEmailVerified(userId);

      return { success: true };
    },

    /**
     * Re-send an OTP code for a user (identified by email to keep this public-safe).
     */
    async resendOtp({ email }) {
      const user = await userRepository.findByEmail(email);
      if (!user) {
        // Silent — no enumeration
        return { success: true };
      }

      if (user.email_verified_at) {
        const err = new Error('Already verified');
        err.statusCode = 409;
        throw err;
      }

      // Mark old unused codes as used
      const { Op } = require('sequelize');
      await EmailVerification.update(
        { used_at: new Date() },
        { where: { user_id: user.id, used_at: null } }
      );

      const code = generateOtpCode();
      const expiresAt = new Date(Date.now() + OTP_EXPIRATION_MS);
      await EmailVerification.create({ user_id: user.id, code, expires_at: expiresAt });

      try {
        await publishToRabbit('events', 'notification.send-email', {
          type: 'email-verification',
          to: user.email,
          data: { code }
        });
      } catch (e) {
        logger.warn('Failed to publish resend-otp event: ' + e.message);
      }

      return { success: true };
    },

    /**
     * Initiate a password reset — always returns success to prevent enumeration.
     */
    async forgotPassword({ email }) {
      const user = await userRepository.findByEmail(email);
      if (!user) {
        return { success: true, message: 'If the email exists, a reset link has been sent' };
      }

      const token = generateResetToken();
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
      await PasswordReset.create({ user_id: user.id, token, expires_at: expiresAt });

      try {
        await publishToRabbit('events', 'notification.send-email', {
          type: 'password-reset',
          to: user.email,
          data: { token, resetUrl: `${process.env.APP_URL || ''}/reset-password?token=${token}` }
        });
      } catch (e) {
        logger.warn('Failed to publish password-reset event: ' + e.message);
      }

      return { success: true, message: 'If the email exists, a reset link has been sent' };
    },

    /**
     * Complete a password reset.
     */
    async resetPassword({ token, newPassword }) {
      const record = await PasswordReset.findOne({ where: { token, used_at: null } });

      if (!record) {
        const err = new Error('Invalid or expired token');
        err.statusCode = 400;
        throw err;
      }

      if (record.expires_at < new Date()) {
        const err = new Error('Invalid or expired token');
        err.statusCode = 400;
        throw err;
      }

      const password_hash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
      await userRepository.update(record.user_id, {
        password_hash,
        password_reset_required: false,
        failed_login_attempts: 0,
        locked_until: null
      });

      await record.update({ used_at: new Date() });

      // Invalidate all existing refresh tokens by bumping token_version
      await userRepository.bumpTokenVersion(record.user_id);

      auditLog('password_reset', record.user_id, 'auth', record.user_id);

      return { success: true };
    },

    /**
     * Rotate refresh token — return new access + refresh tokens.
     */
    async refresh({ refreshToken }) {
      let decoded;
      try {
        decoded = getJwt().verify(refreshToken);
      } catch (e) {
        const err = new Error('Invalid or expired refresh token');
        err.statusCode = 401;
        throw err;
      }

      const { sub, jti, exp, tver } = decoded;

      // Check blocklist
      if (jti && await isJtiBlocked(jti)) {
        const err = new Error('Refresh token has been revoked');
        err.statusCode = 401;
        throw err;
      }

      // Validate token_version
      const user = await userRepository.findById(sub, { skipCache: true });
      if (!user) {
        const err = new Error('User not found');
        err.statusCode = 401;
        throw err;
      }

      if (typeof tver === 'number' && tver !== (user.token_version || 0)) {
        const err = new Error('Refresh token has been invalidated');
        err.statusCode = 401;
        throw err;
      }

      // Blocklist old jti
      if (jti && exp) {
        await blockJti(jti, exp);
      }

      const newJti = uuidv4();
      const accessToken = signAccessToken(user);
      const newRefreshToken = signRefreshToken(user, newJti);

      return { accessToken, refreshToken: newRefreshToken };
    },

    /**
     * Logout — blocklist both the access token and the refresh token.
     *
     * @param {object} opts
     * @param {string} [opts.accessJti]  - jti from the access token
     * @param {number} [opts.accessExp]  - exp from the access token (Unix seconds)
     * @param {string} [opts.refreshToken] - raw refresh token string (decoded here to extract jti/exp)
     * @param {number|null} [opts.userId] - actor user id for audit log (from request.user)
     */
    async logout({ accessJti, accessExp, refreshToken, userId }) {
      const tasks = [];

      // Blocklist the access token by jti
      if (accessJti && accessExp) {
        tasks.push(blockJti(accessJti, accessExp));
      }

      // Decode and blocklist the refresh token if provided
      if (refreshToken) {
        try {
          const decoded = getJwt().decode(refreshToken);
          if (decoded && decoded.jti && decoded.exp) {
            tasks.push(blockJti(decoded.jti, decoded.exp));
          }
        } catch (_) {
          // Malformed refresh token — nothing to blocklist; continue gracefully
        }
      }

      await Promise.all(tasks);

      auditLog('logout', userId || null, 'auth', userId || null);

      return { success: true };
    },

    /**
     * Strip sensitive fields from a user object before returning to client.
     */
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

module.exports = { createAuthService };
