const API_KEY_SCOPES = Object.freeze({
  EVENTS_READ: 'events:read',
  REGISTRATIONS_READ: 'registrations:read',
  CHECKINS_READ: 'checkins:read',
  REPORTS_READ: 'reports:read',
  INCIDENTS_READ: 'incidents:read',
});

const SUPPORTED_API_KEY_SCOPES = Object.freeze(Object.values(API_KEY_SCOPES));

module.exports = { API_KEY_SCOPES, SUPPORTED_API_KEY_SCOPES };
