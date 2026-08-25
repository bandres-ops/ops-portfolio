const permissionAliases = {
  'registrations.update': ['registrations.mark_paid', 'registrations.cancel'],
};

export const normalizePermissions = (permissions = {}) =>
  Object.entries(permissions).reduce((acc, [key, value]) => {
    if (value) {
      acc[key] = true;
    }
    return acc;
  }, {});

export const hasPermission = (permissions, requiredPermission) => {
  if (!requiredPermission) return false;

  const normalized = normalizePermissions(permissions);
  if (normalized['*']) return true;
  if (normalized[requiredPermission]) return true;

  const aliases = permissionAliases[requiredPermission] || [];
  if (aliases.some((permission) => normalized[permission])) return true;

  const [domain] = requiredPermission.split('.');
  return Boolean(normalized[`${domain}.*`]);
};

export const hasAnyPermission = (permissions, requiredPermissions = []) =>
  requiredPermissions.some((permission) => hasPermission(permissions, permission));

export const hasAllPermissions = (permissions, requiredPermissions = []) =>
  requiredPermissions.every((permission) => hasPermission(permissions, permission));

export const canAccessScanner = (user) =>
  Boolean(user?.staffId && hasPermission(user?.permissions, 'scanner.access'));

export const getLandingRoute = (user) => {
  if (!user) return '/login';

  const eventId = user.eventId ? String(user.eventId) : '';
  const permissions = user.permissions || {};

  if (user.accessScope === 'superadmin') {
    return '/superadmin/saas';
  }

  if (user.accessScope === 'admin' || user.accessScope === 'owner') {
    return '/dashboard';
  }

  if (canAccessScanner(user)) {
    return `/event/${eventId}/scanner`;
  }

  if (eventId) {
    if (hasPermission(permissions, 'registrations.read')) {
      return `/event/${eventId}`;
    }

    if (hasPermission(permissions, 'event.stats.read')) {
      return `/event/${eventId}/reports`;
    }

    if (hasPermission(permissions, 'staff.read')) {
      return `/event/${eventId}/staff`;
    }

    if (hasPermission(permissions, 'event.form.manage')) {
      return `/event/${eventId}/forms`;
    }

    if (hasPermission(permissions, 'location.read')) {
      return `/event/${eventId}/map`;
    }
  }

  return '/login';
};

export const canUseEventSection = (user, permission) => {
  if (user?.accessScope === 'superadmin' || user?.accessScope === 'admin') return true;
  return Boolean(user?.permissions && hasPermission(user.permissions, permission));
};

// Cashless/operational tools are Pro and Enterprise. The API remains the source
// of truth and rejects Standard requests even if a direct URL is used.
export const canUseCashless = (user, event = null) => {
  if (!user) return false;
  // Superadmin can always see everything
  if (user.accessScope === 'superadmin') return true;
  // For owners/admins: Pro and Enterprise can see the operational section.
  if (user.accessScope === 'admin' || user.role === 'owner') {
    const plan = user.orgPlanName?.toLowerCase();
    return ['pro', 'enterprise'].includes(plan);
  }
  // Staff: need explicit cashless.access permission AND the org must be Enterprise
  return (
    hasPermission(user.permissions, 'cashless.access') ||
    hasPermission(user.permissions, 'event.form.manage')
  );
};
