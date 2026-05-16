'use strict';

const { DataTypes } = require('sequelize');

const definePasswordResetModel = (masterDb) => {
  const PasswordReset = masterDb.define('PasswordReset', {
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
    token: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true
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
    tableName: 'password_resets',
    timestamps: true,
    underscored: true,
    updatedAt: false, // only created_at
    indexes: [
      {
        fields: ['user_id', 'used_at']
      },
      {
        unique: true,
        fields: ['token']
      }
    ]
  });

  return PasswordReset;
};

module.exports = definePasswordResetModel;
