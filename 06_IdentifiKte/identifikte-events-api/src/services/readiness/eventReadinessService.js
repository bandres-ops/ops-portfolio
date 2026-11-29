const db = require('../../config/database');
const repository = require('../../repositories/readiness/eventReadinessRepository');
const { reviewRegistrationData } = require('./registrationDataReadiness');
const { buildEventReadiness } = require('./buildEventReadiness');
const getEventReadiness = (organizationId, eventId) => db.withTenantTransaction(organizationId, async client => {
  const event = await repository.getEvent(client, organizationId, eventId);
  const counters = await repository.loadCounters(client, organizationId, eventId);
  const data = await reviewRegistrationData(client, organizationId, event);
  return buildEventReadiness({ event, counters, data, checkedAt: new Date().toISOString() });
});
module.exports = { getEventReadiness };
