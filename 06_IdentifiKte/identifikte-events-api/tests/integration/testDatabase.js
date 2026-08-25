const db = require('../../src/config/database');
const { runWithGlobalContext } = require('../../src/middleware/tenantContext');

const withTestGlobalContext = (operation) =>
  runWithGlobalContext({ actor: { type: 'worker', name: 'integration-tests' }, reason: 'integration-fixture-management' }, operation);

module.exports = {
  ...db,
  query: (...args) => withTestGlobalContext(() => db.query(...args)),
  pool: {
    ...db.pool,
    query: (...args) => withTestGlobalContext(() => db.pool.query(...args)),
    connect: (...args) => withTestGlobalContext(() => db.pool.connect(...args)),
    end: (...args) => db.pool.end(...args),
  },
};
