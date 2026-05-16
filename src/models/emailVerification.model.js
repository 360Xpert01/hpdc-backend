'use strict';

const { DataTypes } = require('sequelize');

const defineEmailVerificationModel = (masterDb) => {
  const EmailVerification = masterDb.define('EmailVerification', {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      },
      onDelete: 'CASCADE'
    },
    code: {
      type: DataTypes.STRING(6),
      allowNull: false
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false
    },
    used_at: {
      type: DataTypes.DATE,
      allowNull: true
    }
  }, {
    tableName: 'email_verifications',
    timestamps: true,
    underscored: true,
    updatedAt: false, // only created_at managed automatically
    indexes: [
      {
        fields: ['user_id', 'used_at']
      }
    ]
  });

  return EmailVerification;
};

module.exports = defineEmailVerificationModel;
