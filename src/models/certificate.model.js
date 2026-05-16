'use strict';

const { DataTypes } = require('sequelize');

const defineCertificateModel = (masterDb) => {
  const Certificate = masterDb.define('Certificate', {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true
    },
    certificate_id: {
      type: DataTypes.STRING(64),
      allowNull: false,
      // unique: true is intentionally removed from the column definition —
      // Sequelize re-adds an anonymous constraint on every sync({ alter: true }),
      // accumulating duplicates. The constraint is declared once via the indexes
      // array below with an explicit stable name, preventing re-creation.
      validate: {
        is: /^HPDC-ESG-\d{4}-\d{3}$/
      }
    },
    status: {
      type: DataTypes.ENUM('valid', 'expired', 'suspended'),
      allowNull: false,
      defaultValue: 'valid'
    },
    company_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    site_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    location: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    issue_date: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },
    expiry_date: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },
    certification_body: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    scheme_owner: {
      type: DataTypes.STRING(64),
      allowNull: false,
      defaultValue: 'HPDC'
    },
    scope_statement: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    verification_message: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    company_user_id: {
      type: DataTypes.INTEGER,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id'
      }
    }
  }, {
    tableName: 'certificates',
    timestamps: true,
    underscored: true,
    indexes: [
      { name: 'certificates_certificate_id_unique', unique: true, fields: ['certificate_id'] },
      { name: 'certificates_status_idx', fields: ['status'] },
      { name: 'certificates_company_user_id_idx', fields: ['company_user_id'] },
      { name: 'certificates_expiry_date_idx', fields: ['expiry_date'] }
    ]
  });

  return Certificate;
};

module.exports = defineCertificateModel;
