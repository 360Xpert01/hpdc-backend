'use strict';

// Ported from Hpdc-Certificate-Verify/artifacts/api-server/src/lib/seed.ts
// camelCase (Drizzle) → snake_case (Sequelize).
// company_clerk_id (original) → company_user_id: null — Clerk IDs don't exist in the
// new schema; an admin can assign ownership via PATCH /certificates/:id later.
// certification_body and scheme_owner default to 'HPDC' where not set in the source.

const DEMO_CERTS = [
  {
    certificate_id: 'HPDC-ESG-2024-001',
    company_name: 'Saudi Aramco',
    site_name: 'Dhahran Headquarters',
    location: 'Dhahran, Eastern Province, Saudi Arabia',
    issue_date: '2024-01-15',
    expiry_date: '2027-01-14',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Environmental management, social responsibility, and corporate governance practices across upstream oil and gas operations, including environmental impact assessments, community engagement programs, and board-level governance structures.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-002',
    company_name: 'Saudi Electricity Company (SEC)',
    site_name: 'Riyadh Power Plant No. 10',
    location: 'Riyadh, Riyadh Province, Saudi Arabia',
    issue_date: '2024-03-01',
    expiry_date: '2027-02-28',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Sustainable energy generation and distribution operations, including renewable energy integration, emissions monitoring, and employee occupational health and safety programs.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2023-015',
    company_name: 'SABIC',
    site_name: 'Al Jubail Industrial City Plant',
    location: 'Al Jubail, Eastern Province, Saudi Arabia',
    issue_date: '2021-06-10',
    expiry_date: '2024-06-09',
    status: 'expired',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Petrochemical manufacturing operations covering environmental compliance, chemical waste management, and employee welfare programs across Al Jubail production facilities.',
    verification_message: 'This certificate has expired.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-008',
    company_name: "Ma'aden (Saudi Arabian Mining Company)",
    site_name: "Wa'ad Al Shamal Phosphate Complex",
    location: 'Northern Borders Province, Saudi Arabia',
    issue_date: '2023-09-01',
    expiry_date: '2026-08-31',
    status: 'suspended',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Mining and minerals processing operations, land reclamation, environmental restoration, and occupational health management across phosphate extraction and processing facilities.',
    verification_message: 'This certificate is currently suspended.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-011',
    company_name: 'stc (Saudi Telecom Company)',
    site_name: 'Riyadh HQ — Digital Infrastructure Division',
    location: 'Riyadh, Riyadh Province, Saudi Arabia',
    issue_date: '2024-05-20',
    expiry_date: '2027-05-19',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Digital infrastructure operations, data center energy efficiency, employee diversity programs, and cybersecurity governance frameworks aligned with Vision 2030 digital economy objectives.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-020',
    company_name: 'Emirates Global Aluminium (EGA)',
    site_name: 'Jebel Ali Smelting Complex',
    location: 'Jebel Ali, Dubai, United Arab Emirates',
    issue_date: '2024-02-10',
    expiry_date: '2027-02-09',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Primary aluminium smelting operations covering carbon footprint reduction, water recycling initiatives, community development programs, and supply chain transparency reporting.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2023-031',
    company_name: 'ADNOC Logistics & Services',
    site_name: 'Abu Dhabi Marine Terminal',
    location: 'Abu Dhabi, United Arab Emirates',
    issue_date: '2022-11-01',
    expiry_date: '2025-10-31',
    status: 'expired',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Marine logistics, port operations, and petroleum product distribution covering vessel emission monitoring, spill prevention protocols, and port community welfare programs.',
    verification_message: 'This certificate has expired.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-035',
    company_name: 'Kuwait Finance House (KFH)',
    site_name: 'Shuwaikh Central Operations',
    location: 'Shuwaikh, Kuwait City, Kuwait',
    issue_date: '2024-06-01',
    expiry_date: '2027-05-31',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Islamic banking and financial services operations including green financing products, ethical investment screening, financial inclusion programs, and Sharia-compliant ESG governance frameworks.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-042',
    company_name: 'QatarEnergy',
    site_name: 'Ras Laffan LNG Facility',
    location: 'Ras Laffan Industrial City, Qatar',
    issue_date: '2024-04-15',
    expiry_date: '2027-04-14',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Liquefied natural gas production and export operations, including greenhouse gas reduction targets, flare minimization programs, worker welfare standards, and independent ESG audit frameworks.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2023-048',
    company_name: 'Alba (Aluminium Bahrain)',
    site_name: 'Bahrain Smelter — Line 6 Expansion',
    location: 'Askar, Southern Governorate, Bahrain',
    issue_date: '2023-07-01',
    expiry_date: '2026-06-30',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Primary aluminium production with focus on energy efficiency upgrades, water desalination sustainability, occupational health management, and board diversity in line with GCC ESG standards.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-055',
    company_name: 'Jordan Phosphate Mines Company',
    site_name: 'Aqaba Phosphate Port Terminal',
    location: 'Aqaba Special Economic Zone, Jordan',
    issue_date: '2024-01-20',
    expiry_date: '2027-01-19',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Phosphate mining, processing, and port export operations covering land rehabilitation, dust suppression programs, mine community development, and export-chain environmental compliance.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2023-060',
    company_name: 'Egyptian Chemical Industries (KIMA)',
    site_name: 'Aswan Fertiliser Plant',
    location: 'Aswan, Upper Egypt, Egypt',
    issue_date: '2022-09-15',
    expiry_date: '2025-09-14',
    status: 'suspended',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Nitrogen fertiliser production including ammonia synthesis, agricultural community programs, Nile water management compliance, and worker health and safety monitoring programs.',
    verification_message: 'This certificate is currently suspended.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-067',
    company_name: 'Petronas Dagangan Berhad',
    site_name: 'Kuala Lumpur Retail Network HQ',
    location: 'Kuala Lumpur, Federal Territory, Malaysia',
    issue_date: '2024-03-25',
    expiry_date: '2027-03-24',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Downstream petroleum retail operations including fuel station decarbonisation, EV charging rollout, vendor supply chain ESG audits, and community financial literacy programs.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-072',
    company_name: 'PT Pertamina (Persero)',
    site_name: 'Balikpapan Refinery Complex',
    location: 'Balikpapan, East Kalimantan, Indonesia',
    issue_date: '2024-07-01',
    expiry_date: '2027-06-30',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Crude oil refining and distribution operations with biodiversity offset programs, mangrove restoration initiatives, refinery community health programs, and ISO 14001-aligned environmental management.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2023-078',
    company_name: 'Türkiye Petrolleri (TPAO)',
    site_name: 'Ankara Exploration & Production HQ',
    location: 'Ankara, Central Anatolia, Turkey',
    issue_date: '2022-04-01',
    expiry_date: '2025-03-31',
    status: 'expired',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Onshore and offshore petroleum exploration and production with seismic monitoring protocols, indigenous community engagement, petroleum infrastructure environmental impact reporting.',
    verification_message: 'This certificate has expired.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-085',
    company_name: 'Halal Food Authority (HFA)',
    site_name: 'London Certification Centre',
    location: 'London, England, United Kingdom',
    issue_date: '2024-08-01',
    expiry_date: '2027-07-31',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Halal food certification, inspection, and compliance auditing services with sustainable certification methodology, ethical auditing practices, and stakeholder transparency reporting.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-091',
    company_name: 'BASF SE — Catalysts Division',
    site_name: 'Ludwigshafen Chemical Complex',
    location: 'Ludwigshafen, Rhineland-Palatinate, Germany',
    issue_date: '2024-05-05',
    expiry_date: '2027-05-04',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Chemical catalysts research, manufacturing, and supply operations with scope 1-3 emissions tracking, circular economy initiatives, chemical waste neutralisation, and EU taxonomy compliance.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
  {
    certificate_id: 'HPDC-ESG-2024-097',
    company_name: 'Cargill Protein — Halal Division',
    site_name: 'Wichita Processing Facility',
    location: 'Wichita, Kansas, United States',
    issue_date: '2024-09-10',
    expiry_date: '2027-09-09',
    status: 'valid',
    certification_body: 'HPDC',
    scheme_owner: 'HPDC',
    scope_statement:
      'Halal-certified meat processing and global protein supply chain operations with animal welfare auditing, antibiotic stewardship programs, water usage reduction targets, and living wage compliance.',
    verification_message: 'This certificate has been verified and is currently valid.',
  },
];

const DEMO_CERT_IDS = DEMO_CERTS.map((c) => c.certificate_id);

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    for (const cert of DEMO_CERTS) {
      const [existing] = await queryInterface.sequelize.query(
        `SELECT id FROM certificates WHERE certificate_id = :cid LIMIT 1`,
        { replacements: { cid: cert.certificate_id }, type: queryInterface.sequelize.QueryTypes.SELECT }
      );

      if (existing) {
        console.log(`[seed:certs] ${cert.certificate_id} already exists; skipping`);
        continue;
      }

      await queryInterface.bulkInsert('certificates', [
        {
          ...cert,
          company_user_id: null,
          created_at: now,
          updated_at: now,
        },
      ]);
    }

    console.log(`[seed:certs] Ensured ${DEMO_CERTS.length} demo certificates`);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete(
      'certificates',
      { certificate_id: DEMO_CERT_IDS },
      {}
    );
  },
};
