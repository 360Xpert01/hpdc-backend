'use strict';

const { DataTypes } = require('sequelize');

const defineApplicationModel = (masterDb) => {
  const Application = masterDb.define('Application', {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },
    application_number: {
      type: DataTypes.STRING(32),
      allowNull: false,
      // unique: true is intentionally removed from the column definition —
      // Sequelize re-adds an anonymous constraint on every sync({ alter: true }),
      // accumulating duplicates. The constraint is declared once via the indexes
      // array below with an explicit stable name, preventing re-creation.
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id'
      }
    },
    company_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    contact_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    phone: {
      type: DataTypes.STRING(64),
      allowNull: false
    },
    sector: {
      type: DataTypes.STRING(64),
      allowNull: false
    },
    site_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    site_location: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    stage: {
      type: DataTypes.ENUM(
        'submitted',
        'under_review',
        'assessment_scheduled',
        'assessment_done',
        'approved',
        'certificate_issued',
        'rejected'
      ),
      allowNull: false,
      defaultValue: 'submitted'
    },
    stage_notes: {
      type: DataTypes.TEXT,
      allowNull: true
    }
  }, {
    tableName: 'applications',
    timestamps: true,
    underscored: true,
    indexes: [
      { name: 'applications_application_number_unique', unique: true, fields: ['application_number'] },
      { name: 'applications_user_id_created_at_idx', fields: ['user_id', 'created_at'] },
      { name: 'applications_stage_idx', fields: ['stage'] }
    ]
  });

  return Application;
};

module.exports = defineApplicationModel;
