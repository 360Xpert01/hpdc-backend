'use strict';

const schemas = {
  authRegister: {
    $id: 'authRegister',
    type: 'object',
    required: ['email', 'password', 'accountType'],
    additionalProperties: false,
    properties: {
      email: {
        type: 'string',
        format: 'email',
        transform: ['trim', 'toLowerCase'],
        errorMessage: {
          format: 'Please provide a valid email address',
          _: 'Email is required'
        }
      },
      password: {
        type: 'string',
        minLength: 8,
        maxLength: 128,
        pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*])',
        errorMessage: {
          minLength: 'Password must be at least 8 characters',
          pattern: 'Password must contain uppercase, lowercase, number, and special character',
          _: 'Password is required'
        }
      },
      accountType: {
        type: 'string',
        enum: ['individual', 'company'],
        errorMessage: {
          enum: 'accountType must be "individual" or "company"',
          _: 'accountType is required'
        }
      },
      // Optional onboarding profile fields collected at registration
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
    }
  },

  authLogin: {
    $id: 'authLogin',
    type: 'object',
    required: ['email', 'password'],
    additionalProperties: false,
    properties: {
      email: {
        type: 'string',
        format: 'email',
        transform: ['trim', 'toLowerCase'],
        errorMessage: {
          format: 'Please provide a valid email address',
          _: 'Email is required'
        }
      },
      password: {
        type: 'string',
        minLength: 1,
        errorMessage: {
          _: 'Password is required'
        }
      }
    }
  },

  authVerifyOtp: {
    $id: 'authVerifyOtp',
    type: 'object',
    required: ['userId', 'code'],
    properties: {
      userId: {
        type: 'integer',
        minimum: 1,
        errorMessage: {
          _: 'userId is required'
        }
      },
      code: {
        type: 'string',
        minLength: 6,
        maxLength: 6,
        pattern: '^[0-9]{6}$',
        errorMessage: {
          pattern: 'Code must be exactly 6 digits',
          _: 'OTP code is required'
        }
      }
    }
  },

  authResendOtp: {
    $id: 'authResendOtp',
    type: 'object',
    required: ['email'],
    properties: {
      email: {
        type: 'string',
        format: 'email',
        transform: ['trim', 'toLowerCase'],
        errorMessage: {
          format: 'Please provide a valid email address',
          _: 'Email is required'
        }
      }
    }
  },

  authForgotPassword: {
    $id: 'authForgotPassword',
    type: 'object',
    required: ['email'],
    properties: {
      email: {
        type: 'string',
        format: 'email',
        transform: ['trim', 'toLowerCase'],
        errorMessage: {
          format: 'Please provide a valid email address',
          _: 'Email is required'
        }
      }
    }
  },

  authResetPassword: {
    $id: 'authResetPassword',
    type: 'object',
    required: ['token', 'newPassword'],
    properties: {
      token: {
        type: 'string',
        minLength: 1,
        errorMessage: {
          _: 'Token is required'
        }
      },
      newPassword: {
        type: 'string',
        minLength: 8,
        maxLength: 128,
        pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*])',
        errorMessage: {
          minLength: 'Password must be at least 8 characters',
          pattern: 'Password must contain uppercase, lowercase, number, and special character',
          _: 'New password is required'
        }
      }
    }
  }
};

module.exports = schemas;
