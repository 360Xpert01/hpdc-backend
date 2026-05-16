'use strict';

/**
 * Cutover seeder: migrate data from the original Drizzle/Clerk Postgres
 * into the new HPDC Sequelize schema.
 *
 * Prerequisites
 * -------------
 * - Set LEGACY_PG_URL to a read-only connection string for the old database.
 *   If the env var is absent the seeder is a no-op (safe for CI / dev runs
 *   where the legacy DB isn't available).
 * - Set MIGRATION_DRY_RUN=true to inspect what would be inserted without
 *   actually writing anything.
 *
 * Idempotence
 * -----------
 * Every entity is looked up by its natural key before INSERT:
 *   users        → email
 *   certificates → certificate_id
 *   applications → application_number
 * Re-running the seeder against the same target DB is safe.
 *
 * Column mapping
 * --------------
 * Legacy (Drizzle)                 → New (Sequelize)
 * users.clerk_id                   → not migrated (dropped)
 * users.*                          → users.*  (snake_case is identical)
 * users.password_hash              → null (password_reset_required = true)
 * certificates.company_clerk_id    → certificates.company_user_id  (via clerk→id map)
 * applications.clerk_id            → applications.user_id           (via clerk→id map)
 */

const { Sequelize, QueryTypes } = require('sequelize');

module.exports = {
  async up(queryInterface) {
    const legacyUrl = process.env.LEGACY_PG_URL;
    if (!legacyUrl) {
      console.log('[migrate] LEGACY_PG_URL not set; skipping legacy data migration');
      return;
    }

    const dryRun = process.env.MIGRATION_DRY_RUN === 'true';
    if (dryRun) {
      console.log('[migrate] DRY RUN — no writes will be performed');
    }

    // Read-only connection to the legacy Drizzle Postgres
    const legacy = new Sequelize(legacyUrl, {
      dialect: 'postgres',
      logging: false,
    });

    try {
      await legacy.authenticate();
      console.log('[migrate] Connected to legacy database');
    } catch (err) {
      console.error('[migrate] Cannot connect to legacy database:', err.message);
      throw err;
    }

    // ------------------------------------------------------------------ //
    // 1) USERS
    // ------------------------------------------------------------------ //
    const legacyUsers = await legacy.query(
      `SELECT
         id,
         clerk_id,
         email,
         role,
         company_name,
         account_type,
         onboarding_completed,
         phone,
         country,
         sector,
         job_title,
         reason_for_esg,
         company_registration_number,
         number_of_employees,
         website,
         contact_person_name,
         created_at
       FROM users`,
      { type: QueryTypes.SELECT }
    );
    console.log(`[migrate] Found ${legacyUsers.length} legacy users`);

    // clerk_id → new local integer id
    const userIdMap = new Map();

    let usersInserted = 0;
    let usersSkipped = 0;

    for (const lu of legacyUsers) {
      // Idempotent: if email already exists map clerk_id → existing id and skip
      const [existing] = await queryInterface.sequelize.query(
        'SELECT id FROM users WHERE email = :email LIMIT 1',
        { replacements: { email: lu.email }, type: QueryTypes.SELECT }
      );

      if (existing) {
        userIdMap.set(lu.clerk_id, existing.id);
        usersSkipped++;
        continue;
      }

      if (dryRun) {
        console.log(`[migrate] DRY: would insert user ${lu.email} (legacy clerk_id=${lu.clerk_id})`);
        continue;
      }

      // Insert with password_reset_required = true so the user is forced
      // through the forgot-password flow on first login attempt.
      const rows = await queryInterface.bulkInsert(
        'users',
        [{
          email: lu.email,
          password_hash: null,
          password_reset_required: true,
          role: lu.role || 'company',
          account_type: lu.account_type || 'company',
          onboarding_completed: !!lu.onboarding_completed,
          email_verified_at: new Date(), // assume migrated users had verified emails via Clerk
          failed_login_attempts: 0,
          token_version: 0,
          company_name: lu.company_name || null,
          phone: lu.phone || null,
          country: lu.country || null,
          sector: lu.sector || null,
          job_title: lu.job_title || null,
          reason_for_esg: lu.reason_for_esg || null,
          company_registration_number: lu.company_registration_number || null,
          number_of_employees: lu.number_of_employees || null,
          website: lu.website || null,
          contact_person_name: lu.contact_person_name || null,
          created_at: lu.created_at || new Date(),
          updated_at: new Date(),
        }],
        { returning: true }
      );

      // bulkInsert with returning:true gives us the inserted rows so we can
      // grab the auto-generated PK for the foreign-key map.
      // When returning is not supported by the driver, fall back to re-query.
      let newId;
      if (Array.isArray(rows) && rows[0] && rows[0].id) {
        newId = rows[0].id;
      } else {
        const [found] = await queryInterface.sequelize.query(
          'SELECT id FROM users WHERE email = :email LIMIT 1',
          { replacements: { email: lu.email }, type: QueryTypes.SELECT }
        );
        newId = found && found.id;
      }

      if (newId) {
        userIdMap.set(lu.clerk_id, newId);
        usersInserted++;
      } else {
        console.warn(`[migrate] Could not resolve new id for migrated user ${lu.email}`);
      }
    }

    console.log(`[migrate] Users: ${usersInserted} inserted, ${usersSkipped} already existed`);
    console.log(`[migrate] Clerk-ID map has ${userIdMap.size} entries`);

    // ------------------------------------------------------------------ //
    // 2) CERTIFICATES
    // ------------------------------------------------------------------ //
    const legacyCerts = await legacy.query(
      `SELECT
         certificate_id,
         status,
         company_name,
         site_name,
         location,
         issue_date,
         expiry_date,
         certification_body,
         scheme_owner,
         scope_statement,
         verification_message,
         company_clerk_id,
         created_at,
         updated_at
       FROM certificates`,
      { type: QueryTypes.SELECT }
    );
    console.log(`[migrate] Found ${legacyCerts.length} legacy certificates`);

    let certInserted = 0;
    let certSkipped = 0;
    let certUnmapped = 0;

    for (const lc of legacyCerts) {
      // Idempotent: skip if certificate_id already exists
      const [existing] = await queryInterface.sequelize.query(
        'SELECT id FROM certificates WHERE certificate_id = :cid LIMIT 1',
        { replacements: { cid: lc.certificate_id }, type: QueryTypes.SELECT }
      );

      if (existing) {
        certSkipped++;
        continue;
      }

      // Map company_clerk_id → new users.id
      let companyUserId = null;
      if (lc.company_clerk_id) {
        companyUserId = userIdMap.get(lc.company_clerk_id) || null;
        if (!companyUserId) {
          certUnmapped++;
          console.warn(
            `[migrate] Unmappable company_clerk_id=${lc.company_clerk_id} for cert ${lc.certificate_id}; setting company_user_id=null`
          );
        }
      }

      if (dryRun) {
        console.log(`[migrate] DRY: would insert cert ${lc.certificate_id}`);
        continue;
      }

      await queryInterface.bulkInsert('certificates', [{
        certificate_id: lc.certificate_id,
        status: lc.status,
        company_name: lc.company_name,
        site_name: lc.site_name,
        location: lc.location,
        issue_date: lc.issue_date,
        expiry_date: lc.expiry_date,
        certification_body: lc.certification_body,
        scheme_owner: lc.scheme_owner || 'HPDC',
        scope_statement: lc.scope_statement,
        verification_message: lc.verification_message,
        company_user_id: companyUserId,
        created_at: lc.created_at || new Date(),
        updated_at: lc.updated_at || new Date(),
      }]);
      certInserted++;
    }

    console.log(
      `[migrate] Certificates: ${certInserted} inserted, ${certSkipped} already existed, ${certUnmapped} unmappable owners`
    );

    // ------------------------------------------------------------------ //
    // 3) APPLICATIONS
    // ------------------------------------------------------------------ //
    const legacyApps = await legacy.query(
      `SELECT
         application_number,
         clerk_id,
         company_name,
         contact_name,
         email,
         phone,
         sector,
         site_name,
         site_location,
         notes,
         stage,
         stage_notes,
         created_at,
         updated_at
       FROM applications`,
      { type: QueryTypes.SELECT }
    );
    console.log(`[migrate] Found ${legacyApps.length} legacy applications`);

    let appInserted = 0;
    let appSkipped = 0;
    let appOrphan = 0;

    for (const la of legacyApps) {
      // Idempotent: skip if application_number already exists
      const [existing] = await queryInterface.sequelize.query(
        'SELECT id FROM applications WHERE application_number = :an LIMIT 1',
        { replacements: { an: la.application_number }, type: QueryTypes.SELECT }
      );

      if (existing) {
        appSkipped++;
        continue;
      }

      // Map clerk_id → new users.id; skip orphaned applications
      const userId = userIdMap.get(la.clerk_id);
      if (!userId) {
        appOrphan++;
        console.warn(
          `[migrate] Orphan application ${la.application_number} (clerk_id=${la.clerk_id} not in migration map); skipping`
        );
        continue;
      }

      if (dryRun) {
        console.log(`[migrate] DRY: would insert application ${la.application_number}`);
        continue;
      }

      await queryInterface.bulkInsert('applications', [{
        application_number: la.application_number,
        user_id: userId,
        company_name: la.company_name,
        contact_name: la.contact_name,
        email: la.email,
        phone: la.phone,
        sector: la.sector,
        site_name: la.site_name,
        site_location: la.site_location,
        notes: la.notes || null,
        stage: la.stage || 'submitted',
        stage_notes: la.stage_notes || null,
        created_at: la.created_at || new Date(),
        updated_at: la.updated_at || new Date(),
      }]);
      appInserted++;
    }

    console.log(
      `[migrate] Applications: ${appInserted} inserted, ${appSkipped} already existed, ${appOrphan} orphaned`
    );

    await legacy.close();
    console.log('[migrate] Migration complete.');
  },

  async down() {
    // The migration is intentionally one-way. The down() is a no-op because
    // truncating the new tables would destroy data that may also include
    // records created natively (new registrations, new certs). Rollback must
    // be done manually via a point-in-time restore of the target database.
    console.log('[migrate] down() is a no-op — rollback manually via DB restore if needed.');
  },
};
