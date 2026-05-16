'use strict';

/**
 * HPDC application-module Ajv schemas.
 * Loaded automatically by src/validator/index.js at boot.
 *
 * Security note:
 * - `application_number` is NEVER an accepted client field. Generated server-side.
 *   additionalProperties: false on applicationCreate rejects any client-supplied value.
 * - `user_id` is also not a client field — extracted from the JWT in the controller.
 * - `stage` is not accepted on create — always defaults to 'submitted'.
 */

const STAGE_ENUM = [
  'submitted',
  'under_review',
  'assessment_scheduled',
  'assessment_done',
  'approved',
  'certificate_issued',
  'rejected'
];

const schemas = {
  // ----------------------------------------------------------------
  // POST /application  — submit body (authenticated)
  // application_number, user_id, and stage are all server-side.
  // ----------------------------------------------------------------
  applicationCreate: {
    $id: 'applicationCreate',
    type: 'object',
    required: [
      'company_name',
      'contact_name',
      'email',
      'phone',
      'sector',
      'site_name',
      'site_location'
    ],
    additionalProperties: false,
    properties: {
      company_name:  { type: 'string', minLength: 1, maxLength: 255 },
      contact_name:  { type: 'string', minLength: 1, maxLength: 255 },
      email:         { type: 'string', format: 'email', maxLength: 255 },
      phone:         { type: 'string', minLength: 1, maxLength: 64 },
      sector:        { type: 'string', minLength: 1, maxLength: 64 },
      site_name:     { type: 'string', minLength: 1, maxLength: 255 },
      site_location: { type: 'string', minLength: 1, maxLength: 255 },
      notes:         { type: 'string', maxLength: 5000 }
    }
  },

  // ----------------------------------------------------------------
  // GET /application and GET /application/my  — query string
  // ----------------------------------------------------------------
  applicationListQuery: {
    $id: 'applicationListQuery',
    type: 'object',
    properties: {
      page:  { type: 'integer', minimum: 1, default: 1 },
      limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      stage: { type: 'string', enum: STAGE_ENUM }
    },
    additionalProperties: false
  },

  // ----------------------------------------------------------------
  // PATCH /application/:id/stage  — stage advance body (admin)
  // ----------------------------------------------------------------
  applicationStageUpdate: {
    $id: 'applicationStageUpdate',
    type: 'object',
    required: ['stage'],
    additionalProperties: false,
    properties: {
      stage:       { type: 'string', enum: STAGE_ENUM },
      stageNotes:  { type: 'string', maxLength: 2000 }
    }
  },

  // ----------------------------------------------------------------
  // Response schemas (fast-json-stringify serialisation)
  // ----------------------------------------------------------------
  applicationResponse: {
    $id: 'applicationResponse',
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      message: { type: 'string' },
      data: {
        type: 'object',
        properties: {
          id:                 { type: 'integer' },
          application_number: { type: 'string' },
          user_id:            { type: 'integer' },
          company_name:       { type: 'string' },
          contact_name:       { type: 'string' },
          email:              { type: 'string' },
          phone:              { type: 'string' },
          sector:             { type: 'string' },
          site_name:          { type: 'string' },
          site_location:      { type: 'string' },
          notes:              { type: ['string', 'null'] },
          stage:              { type: 'string' },
          stage_notes:        { type: ['string', 'null'] },
          created_at:         { type: 'string' },
          updated_at:         { type: 'string' }
        }
      }
    }
  },

  applicationListResponse: {
    $id: 'applicationListResponse',
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      data: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id:                 { type: 'integer' },
            application_number: { type: 'string' },
            user_id:            { type: 'integer' },
            company_name:       { type: 'string' },
            contact_name:       { type: 'string' },
            email:              { type: 'string' },
            phone:              { type: 'string' },
            sector:             { type: 'string' },
            site_name:          { type: 'string' },
            site_location:      { type: 'string' },
            notes:              { type: ['string', 'null'] },
            stage:              { type: 'string' },
            stage_notes:        { type: ['string', 'null'] },
            created_at:         { type: 'string' },
            updated_at:         { type: 'string' }
          }
        }
      },
      pagination: {
        type: 'object',
        properties: {
          page:       { type: 'integer' },
          limit:      { type: 'integer' },
          total:      { type: 'integer' },
          totalPages: { type: 'integer' }
        }
      }
    }
  }
};

module.exports = schemas;
