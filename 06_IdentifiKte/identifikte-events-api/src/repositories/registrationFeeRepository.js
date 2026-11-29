const db = require('../config/database');
const { registrationCommissionSql } = require('./finance/registrationCommissionSql');
const getRecordedFees = async ({ eventId = null, organizationId = null, periodStart = null, periodEnd = null, search = null, excludeSystemOrganization = false }, client = db) => {
  const result = await client.query(registrationCommissionSql, [eventId, organizationId, periodStart, periodEnd, search, excludeSystemOrganization]);
  return result.rows;
};
module.exports = { getRecordedFees };
