'use strict';

const bcrypt = require('bcrypt');

module.exports = {
  async up(queryInterface) {
    const email = process.env.SEED_ADMIN_EMAIL;
    const password = process.env.SEED_ADMIN_PASSWORD;

    if (!email || !password) {
      console.warn('[seed:admin] SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD not set; skipping admin seed');
      return;
    }

    // Idempotent: skip if a user with this email already exists
    const [existing] = await queryInterface.sequelize.query(
      `SELECT id FROM users WHERE email = :email LIMIT 1`,
      { replacements: { email }, type: queryInterface.sequelize.QueryTypes.SELECT }
    );

    if (existing) {
      console.log(`[seed:admin] User ${email} already exists (id=${existing.id}); skipping`);
      return;
    }

    const hash = await bcrypt.hash(password, 12);

    await queryInterface.bulkInsert('users', [
      {
        email,
        password_hash: hash,
        role: 'admin',
        account_type: 'company',
        onboarding_completed: true,
        email_verified_at: new Date(),
        failed_login_attempts: 0,
        token_version: 0,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);

    console.log(`[seed:admin] Created admin user ${email}`);
  },

  async down(queryInterface) {
    const email = process.env.SEED_ADMIN_EMAIL;
    if (!email) return;
    await queryInterface.bulkDelete('users', { email }, {});
  },
};
