'use strict';

require('dotenv').config({
  path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development',
});

module.exports = {
  development: {
    username: process.env.DB_MASTER_USERNAME,
    password: process.env.DB_MASTER_PASSWORD,
    database: process.env.DB_MASTER_DATABASE,
    host: process.env.DB_MASTER_HOST,
    port: Number(process.env.DB_MASTER_PORT) || 5432,
    dialect: 'postgres',
    logging: false,
  },
  production: {
    username: process.env.DB_MASTER_USERNAME,
    password: process.env.DB_MASTER_PASSWORD,
    database: process.env.DB_MASTER_DATABASE,
    host: process.env.DB_MASTER_HOST,
    port: Number(process.env.DB_MASTER_PORT) || 5432,
    dialect: 'postgres',
    logging: false,
  },
};
