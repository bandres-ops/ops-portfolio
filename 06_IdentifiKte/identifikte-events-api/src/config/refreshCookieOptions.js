const { refreshCookieOptions } = require('./env');

module.exports = { 
  // Both issuing and clearing admin cookies must use this exact canonical
  // configuration. The attendee path is derived from the same secure base.
  refreshCookieOptions,
  attendeeRefreshCookieOptions: { ...refreshCookieOptions, path: '/api/attendee/auth' }
};
