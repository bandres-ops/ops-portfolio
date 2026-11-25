const buildPlatformHealthPayload = ({ operational, services, failedNotifications }) => ({
  success: true,
  data: {
    status: operational ? 'operational' : 'degraded',
    checkedAt: new Date().toISOString(),
    services,
    failedNotifications,
  },
});
module.exports = { buildPlatformHealthPayload };
