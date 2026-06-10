const { Pool } = require('pg');
require('dotenv').config();
const { logger } = require('./logger');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err, client) => {
  logger.error({ err }, 'Unexpected error on idle client');
  process.exit(-1);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool,
};
