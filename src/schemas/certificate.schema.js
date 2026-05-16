'use strict';

/**
 * HPDC certificate-module Ajv schemas.
 * Loaded automatically by src/validator/index.js at boot.
 * Schemas ending in "Response" are compiled as fast-json-stringify serializers.
 * All others are compiled as Ajv validators.
 *
 * Security note:
 * - `certificate_id` is NEVER an accepted client input field. It is generated
 *   server-side and any client-supplied value is silently ignored via
 *   additionalProperties: false in certificateCreate.
 * - `status` is not accepted on CREATE (always defaults to 'valid').
 */

const schemas = {
  // ----------------------------------------------------------------
  // GET /certificate  — query string
  // ----------------------------------------------------------------
  certificateListQuery: {
    $id: 'certificateListQuery',
    type: 'object',
    properties: {
      page:    { type: 'integer', minimum: 1, default: 1 },
      limit:   { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      q:       { type: 'string', maxLength: 200 },
      status:  { type: 'string', enum: ['valid', 'expired', 'suspended'] },
      country: { type: 'string', maxLength: 100 },
      from:    { type: 'string', format: 'date' },
      to:      { type: 'string', format: 'date' }
    },
    additionalProperties: false
  },

  // ----------------------------------------------------------------
  // GET /:certificateId, PATCH /:certificateId  — path params
  // ----------------------------------------------------------------
  certificateGetParams: {
    $id: 'certificateGetParams',
    type: 'object',
    required: ['certificateId'],
    properties: {
      certificateId: {
        type: 'string',
        pattern: '^HPDC-ESG-\\d{4}-\\d{3}$',
        errorMessage: {
          pattern: 'certificateId must match the format HPDC-ESG-YYYY-NNN'
        }
      }
    },
    additionalProperties: false
  },

  // ----------------------------------------------------------------
  // POST /certificate  — create body (admin)
  // NOTE: certificate_id and status are NOT listed here.
  //   additionalProperties: false means any client-supplied values are rejected.
  // ----------------------------------------------------------------
  certificateCreate: {
    $id: 'certificateCreate',
    type: 'object',
    required: [
      'company_name',
      'site_name',
      'location',
      'issue_date',
      'expiry_date',
      'certification_body',
      'scope_statement',
      'verification_message'
    ],
    additionalProperties: false,
    properties: {
      company_name:        { type: 'string', minLength: 1, maxLength: 255 },
      site_name:           { type: 'string', minLength: 1, maxLength: 255 },
      location:            { type: 'string', minLength: 1, maxLength: 255 },
      issue_date:          { type: 'string', format: 'date' },
      expiry_date:         { type: 'string', format: 'date' },
      certification_body:  { type: 'string', minLength: 1, maxLength: 255 },
      scheme_owner:        { type: 'string', maxLength: 64 },
      scope_statement:     { type: 'string', minLength: 1 },
      verification_message:{ type: 'string', minLength: 1 },
      // Admin may optionally link a certificate to a user account
      company_user_id:     { type: ['integer', 'null'] }
    }
  },

  // ----------------------------------------------------------------
  // PATCH /certificate/:certificateId  — update body (admin)
  // Partial update: all fields optional.
  // status IS allowed on update; certificate_id is still NOT.
  // ----------------------------------------------------------------
  certificateUpdate: {
    $id: 'certificateUpdate',
    type: 'object',
    minProperties: 1,
    additionalProperties: false,
    properties: {
      company_name:        { type: 'string', minLength: 1, maxLength: 255 },
      site_name:           { type: 'string', minLength: 1, maxLength: 255 },
      location:            { type: 'string', minLength: 1, maxLength: 255 },
      issue_date:          { type: 'string', format: 'date' },
      expiry_date:         { type: 'string', format: 'date' },
      certification_body:  { type: 'string', minLength: 1, maxLength: 255 },
      scheme_owner:        { type: 'string', maxLength: 64 },
      scope_statement:     { type: 'string', minLength: 1 },
      verification_message:{ type: 'string', minLength: 1 },
      status:              { type: 'string', enum: ['valid', 'expired', 'suspended'] },
      company_user_id:     { type: ['integer', 'null'] }
    },
    errorMessage: {
      minProperties: 'At least one field must be provided for update'
    }
  },

  // ----------------------------------------------------------------
  // Response schema (used by fast-json-stringify for serialisation)
  // ----------------------------------------------------------------
  certificateResponse: {
    $id: 'certificateResponse',
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      message: { type: 'string' },
      data: {
        type: 'object',
        properties: {
          id:                   { type: 'integer' },
          certificate_id:       { type: 'string' },
          status:               { type: 'string' },
          company_name:         { type: 'string' },
          site_name:            { type: 'string' },
          location:             { type: 'string' },
          issue_date:           { type: 'string' },
          expiry_date:          { type: 'string' },
          certification_body:   { type: 'string' },
          scheme_owner:         { type: 'string' },
          scope_statement:      { type: 'string' },
          verification_message: { type: 'string' },
          company_user_id:      { type: ['integer', 'null'] },
          created_at:           { type: 'string' },
          updated_at:           { type: 'string' }
        }
      }
    }
  },

  // ----------------------------------------------------------------
  // List response schema
  // ----------------------------------------------------------------
  certificateListResponse: {
    $id: 'certificateListResponse',
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      data: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id:                   { type: 'integer' },
            certificate_id:       { type: 'string' },
            status:               { type: 'string' },
            company_name:         { type: 'string' },
            site_name:            { type: 'string' },
            location:             { type: 'string' },
            issue_date:           { type: 'string' },
            expiry_date:          { type: 'string' },
            certification_body:   { type: 'string' },
            scheme_owner:         { type: 'string' },
            scope_statement:      { type: 'string' },
            verification_message: { type: 'string' },
            company_user_id:      { type: ['integer', 'null'] },
            created_at:           { type: 'string' },
            updated_at:           { type: 'string' }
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
