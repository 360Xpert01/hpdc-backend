'use strict';

/**
 * HPDC user-module Ajv schemas.
 * These are loaded automatically by src/validator/index.js at boot.
 * Schemas ending in "Response" are compiled as fast-json-stringify serializers.
 * All others are compiled as Ajv validators.
 */
const schemas = {
  // ----------------------------------------------------------------
  // Onboarding — PATCH /users/me/onboarding
  // Only whitelisted fields; mass-assignment guard is also in the service.
  // ----------------------------------------------------------------
  userOnboarding: {
    $id: 'userOnboarding',
    type: 'object',
    minProperties: 1,
    additionalProperties: false,
    properties: {
      accountType: {
        type: 'string',
        enum: ['individual', 'company']
      },
      companyName: { type: 'string', maxLength: 200 },
      phone: { type: 'string', maxLength: 30 },
      country: { type: 'string', maxLength: 100 },
      sector: { type: 'string', maxLength: 100 },
      jobTitle: { type: 'string', maxLength: 100 },
      reasonForEsg: { type: 'string', maxLength: 500 },
      companyRegistrationNumber: { type: 'string', maxLength: 50 },
      numberOfEmployees: { type: 'string', maxLength: 50 },
      website: { type: 'string', maxLength: 200 },
      contactPersonName: { type: 'string', maxLength: 100 }
    },
    errorMessage: {
      minProperties: 'At least one field must be provided'
    }
  },

  // ----------------------------------------------------------------
  // User list query — GET /users
  // ----------------------------------------------------------------
  userListQuery: {
    $id: 'userListQuery',
    type: 'object',
    properties: {
      page: { type: 'integer', minimum: 1, default: 1 },
      limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      q: { type: 'string', maxLength: 100 }
    }
  },

  // ----------------------------------------------------------------
  // Role update — PATCH /users/:id/role
  // ----------------------------------------------------------------
  userRoleUpdate: {
    $id: 'userRoleUpdate',
    type: 'object',
    required: ['role'],
    additionalProperties: false,
    properties: {
      role: {
        type: 'string',
        enum: ['admin', 'company'],
        errorMessage: {
          enum: 'role must be "admin" or "company"',
          _: 'role is required'
        }
      }
    }
  },

  // ----------------------------------------------------------------
  // Kept from boilerplate — referenced by the file-upload stubs which
  // are no longer routed but the validator loads them harmlessly.
  // ----------------------------------------------------------------
  fileUploadResponse: {
    $id: 'fileUploadResponse',
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      message: { type: 'string' }
    }
  },

  getUserFilesQuery: {
    $id: 'getUserFilesQuery',
    type: 'object',
    properties: {
      page: { type: 'integer', minimum: 1, default: 1 },
      limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 }
    }
  },

  getUserFilesResponse: {
    $id: 'getUserFilesResponse',
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      data: { type: 'array', items: { type: 'object' } }
    }
  },

  deleteFilesRequest: {
    $id: 'deleteFilesRequest',
    type: 'object',
    properties: {
      keys: { type: 'array', items: { type: 'string' } }
    }
  },

  deleteFilesResponse: {
    $id: 'deleteFilesResponse',
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      message: { type: 'string' }
    }
  },

  // Simple response schemas referenced by old routes that no longer exist
  // but must stay to prevent Ajv "unknown schema" errors.
  getProfileResponse: {
    $id: 'getProfileResponse',
    type: 'object',
    properties: {
      success: { type: 'boolean' },
      data: { type: 'object' }
    }
  }
};

module.exports = schemas;
