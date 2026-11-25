const { getSuperadminAdmins } = require('./superadmin/accounts/getSuperadminAdmins.js');
const { getAdminAccount } = require('./superadmin/accounts/getAdminAccount.js');
const { runAdminAccountAction } = require('./superadmin/accounts/runAdminAccountAction.js');
const { getAllEvents } = require('./superadmin/events/getAllEvents.js');
const { openEventOperation } = require('./superadmin/events/openEventOperation.js');
const { createEvent } = require('./superadmin/events/createEvent.js');
const { updateEvent } = require('./superadmin/events/updateEvent.js');
const { deleteEvent } = require('./superadmin/events/deleteEvent.js');
const { getStats } = require('./superadmin/health/getStats.js');
const { getAuditLogs } = require('./superadmin/audit/getAuditLogs.js');
const { createAdmin } = require('./superadmin/accounts/createAdmin.js');
const { updateAdmin } = require('./superadmin/accounts/updateAdmin.js');
const { toggleAdminStatus } = require('./superadmin/accounts/toggleAdminStatus.js');
const { getOrganizations } = require('./superadmin/organizations/getOrganizations.js');
const { getPlatformHealth } = require('./superadmin/health/getPlatformHealth.js');
const { createOrganization } = require('./superadmin/organizations/createOrganization.js');
const { updateOrganization } = require('./superadmin/organizations/updateOrganization.js');
const { toggleOrganizationStatus } = require('./superadmin/organizations/toggleOrganizationStatus.js');
const { deleteOrganization } = require('./superadmin/organizations/deleteOrganization.js');
const { createOwner } = require('./superadmin/organizations/createOwner.js');
module.exports = {
  getSuperadminAdmins,
  getAdminAccount,
  runAdminAccountAction,
  getAllEvents,
  openEventOperation,
  createEvent,
  updateEvent,
  deleteEvent,
  getStats,
  getAuditLogs,
  createAdmin,
  updateAdmin,
  toggleAdminStatus,
  getOrganizations,
  getPlatformHealth,
  createOrganization,
  updateOrganization,
  toggleOrganizationStatus,
  deleteOrganization,
  createOwner,
};
