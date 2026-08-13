const db = require('../config/database');
const { tenantStore } = require('../middleware/tenantContext');

/**
 * Handles database transactions centrally to prevent connection leaks
 * and reduce boilerplate in controllers/services.
 */
class TransactionManager {
  /**
   * Executes a callback within a transaction block (BEGIN/COMMIT).
   * Automatically handles ROLLBACK on errors and releases the client.
   * 
   * @param {Function} callback - Async function that receives the active (client)
   * @returns {Promise<any>} Result of the callback
   */
  static async withTransaction(callback) {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      const context = tenantStore.getStore();
      await db.applyContext(client, context);
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        // Ignore rollback errors to not mask the original error
      }
      throw err;
    } finally {
      client.release();
    }
  }
}

module.exports = TransactionManager;
