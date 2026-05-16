const { DataTypes } = require('sequelize');
const bcrypt = require('bcrypt');

const defineUserModel = (masterDb) => {
  const User = masterDb.define('User', {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true
      }
    },
    password_hash: {
      type: DataTypes.STRING,
      allowNull: true // nullable — SSO users will have null
    },
    role: {
      type: DataTypes.ENUM('admin', 'company'),
      allowNull: false,
      defaultValue: 'company'
    },
    account_type: {
      type: DataTypes.ENUM('individual', 'company'),
      allowNull: true,
      defaultValue: 'company'
    },
    onboarding_completed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    email_verified_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    last_login_at: {
      type: DataTypes.DATE,
      allowNull: true
    },
    failed_login_attempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    locked_until: {
      type: DataTypes.DATE,
      allowNull: true
    },
    company_name: {
      type: DataTypes.STRING,
      allowNull: true
    },
    phone: {
      type: DataTypes.STRING,
      allowNull: true
    },
    country: {
      type: DataTypes.STRING,
      allowNull: true
    },
    sector: {
      type: DataTypes.STRING,
      allowNull: true
    },
    job_title: {
      type: DataTypes.STRING,
      allowNull: true
    },
    reason_for_esg: {
      type: DataTypes.STRING,
      allowNull: true
    },
    company_registration_number: {
      type: DataTypes.STRING,
      allowNull: true
    },
    number_of_employees: {
      type: DataTypes.STRING, // label ranges like "10-50", not a numeric value
      allowNull: true
    },
    website: {
      type: DataTypes.STRING,
      allowNull: true
    },
    contact_person_name: {
      type: DataTypes.STRING,
      allowNull: true
    },
    token_version: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false
    },
    password_reset_required: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    }
  }, {
    tableName: 'users',
    timestamps: true,
    underscored: true, // maps createdAt → created_at, updatedAt → updated_at
    indexes: [
      {
        unique: true,
        fields: ['email']
      }
    ]
  });

  // Instance method — used by auth.service to verify a login attempt
  User.prototype.comparePassword = async function (candidatePassword) {
    if (!this.password_hash) return false;
    return bcrypt.compare(candidatePassword, this.password_hash);
  };

  // Instance method — checks whether the account is currently locked out
  User.prototype.isLocked = function () {
    return this.locked_until && this.locked_until > new Date();
  };

  return User;
};

module.exports = defineUserModel;
