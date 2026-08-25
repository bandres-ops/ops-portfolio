const db = require('../config/database');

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
    return db.withTransaction(callback);
  }

  static withTenantTransaction(organizationId, callback) {
    return db.withTenantTransaction(organizationId, callback);
  }

  static withTenantQuery(organizationId, text, params) {
    return db.withTenantQuery(organizationId, text, params);
  }

  static withGlobalTransaction(options, callback) {
    return db.withGlobalTransaction(options, callback);
  }

  static withGlobalQuery(options, text, params) {
    return db.withGlobalQuery(options, text, params);
  }
}

module.exports = TransactionManager;
