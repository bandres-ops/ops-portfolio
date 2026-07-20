const db = require('../config/database');

const OrganizationRepository = {
  getEmailSettings: async (organizationId) => {
    const result = await db.query(
      'SELECT email_settings FROM organizations WHERE id = $1',
      [organizationId]
    );
    return result.rows[0]?.email_settings || {};
  }
};

module.exports = OrganizationRepository;
