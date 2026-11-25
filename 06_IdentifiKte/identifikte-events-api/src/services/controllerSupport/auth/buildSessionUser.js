const db = require('../../../config/database');
const { getScopedEventId } = require('./getScopedEventId.js');
const { resolveEventAccess } = require('../../../middleware/auth');
const buildSessionUser = async (user, client = db) => {
  if (user.role === 'superadmin') {
    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      accessScope: 'superadmin',
      eventId: null,
      staffId: null,
      organizationId: null,
      organization: null,
      permissions: { '*': true },
      termsAccepted: !!user.terms_accepted_version,
    };
  }

  if (user.role === 'admin' || user.role === 'owner') {
    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      accessScope: 'admin',
      eventId: getScopedEventId(user),
      staffId: null,
      organizationId: user.organization_id || null,
      organization: user.org_name ? { name: user.org_name, branding: user.org_branding } : null,
      orgPlanName: user.org_plan_name || null,
      permissions: { '*': true },
      termsAccepted: !!user.terms_accepted_version,
      onboardingState: {
        startedAt: user.onboarding_started_at,
        completedAt: user.onboarding_completed_at,
        currentStep: user.onboarding_current_step,
        completedSteps: user.onboarding_completed_steps || [],
        dismissed: user.onboarding_dismissed,
        dontShowAgain: user.onboarding_dont_show_again,
        lastSeenVersion: user.onboarding_last_seen_version,
      },
    };
  }

  const eventId = getScopedEventId(user);
  const access = eventId
    ? await resolveEventAccess(
        { id: user.id, role: user.role, organizationId: user.organization_id },
        eventId,
        client
      )
    : { allowed: false, permissions: {} };

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    accessScope: access.scope || 'staff',
    eventId,
    staffId: access.staffId || null,
    organizationId: user.organization_id || null,
    organization: user.org_name ? { name: user.org_name, branding: user.org_branding } : null,
    staffRole: access.staffRole || null,
    permissions: access.permissions || {},
    termsAccepted: !!user.terms_accepted_version,
  };
};
module.exports = { buildSessionUser };
