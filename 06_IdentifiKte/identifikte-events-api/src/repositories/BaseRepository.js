const db = require('../config/database');

/**
 * Base Repository pattern implementation.
 * Abstracts direct DB access and allows dependency injection of the client
 * to support transactions.
 */
class BaseRepository {
  /**
   * Returns either the injected transaction client or the global pool
   * @param {Object} [client] - Optional pg PoolClient from a transaction
   * @returns {Object} DB executable (client or pool)
   */
  getDb(client = null) {
    return client || db.pool;
  }

  /**
   * Helper to execute a query
   * @param {string} sql
   * @param {Array} params 
   * @param {Object} [client]
   * @returns {Promise<any>}
   */
  async query(sql, params = [], client = null) {
    const executor = this.getDb(client);
    return await executor.query(sql, params);
  }
}

module.exports = BaseRepository;
