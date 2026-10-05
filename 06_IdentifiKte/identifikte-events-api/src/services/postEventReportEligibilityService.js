const FEATURE_KEY = 'POST_EVENT_REPORT_AUTO_WORKFLOW';
const { FINAL_EVENT_STATUSES, isEventEnded } = require('./eventCompletion');

const canonicalFinishTimestamp = (event) => event?.end_date || event?.updated_at || event?.created_at || null;

const loadActivation = async (client) => {
  const result = await client.query(
    'SELECT activated_at FROM system_feature_activation WHERE feature_key = $1 LIMIT 1',
    [FEATURE_KEY],
  );
  const value = result.rows[0]?.activated_at;
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

const loadEvent = async (client, organizationId, eventId) => {
  const result = await client.query(`
    SELECT id, organization_id, status, end_date AT TIME ZONE 'UTC' AS end_date, updated_at, created_at
      FROM events_base
     WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
     LIMIT 1
  `, [eventId, organizationId]);
  return result.rows[0] || null;
};

const getAutoWorkflowEligibility = async ({ client, organizationId, eventId, event = null, now = new Date() } = {}) => {
  const [activationAt, resolvedEvent] = await Promise.all([
    loadActivation(client),
    event ? Promise.resolve(event) : loadEvent(client, organizationId, eventId),
  ]);
  if (!activationAt) return { eligible: false, reason: 'FEATURE_NOT_ACTIVATED', activationAt: null, event: resolvedEvent };
  if (!resolvedEvent || !isEventEnded(resolvedEvent, now)) {
    return { eligible: false, reason: 'EVENT_NOT_FINISHED', activationAt, event: resolvedEvent };
  }
  const finishedAtValue = canonicalFinishTimestamp(resolvedEvent);
  const finishedAt = finishedAtValue ? new Date(finishedAtValue) : null;
  if (!finishedAt || Number.isNaN(finishedAt.getTime())) {
    return { eligible: false, reason: 'EVENT_FINISH_TIMESTAMP_UNAVAILABLE', activationAt, event: resolvedEvent };
  }
  if (finishedAt < activationAt) {
    return { eligible: false, reason: 'PRE_ACTIVATION_EVENT', activationAt, finishedAt, event: resolvedEvent };
  }
  return { eligible: true, reason: 'ELIGIBLE', activationAt, finishedAt, event: resolvedEvent };
};

module.exports = { FEATURE_KEY, FINAL_EVENT_STATUSES, canonicalFinishTimestamp, loadActivation, getAutoWorkflowEligibility };
