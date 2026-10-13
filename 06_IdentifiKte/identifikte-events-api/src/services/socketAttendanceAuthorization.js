const canJoinAttendanceRoom = (user, eventAccess, hasPermission) => {
  if (!eventAccess?.allowed) return false;
  return eventAccess.scope === 'admin'
    || user?.role === 'superadmin'
    || user?.role === 'saas_owner'
    || hasPermission(eventAccess.permissions, 'registrations.read');
};

module.exports = { canJoinAttendanceRoom };
