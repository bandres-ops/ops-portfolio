const { FRONTEND_URL, APP_BASE_URL } = require('../config/env');
const db = require('../config/database');
const { hasFeature } = require('./billing/featureEntitlementService');
const { resolveEffectiveBranding } = require('./brandingResolver');

const ATTRIBUTION_MODES = Object.freeze({ FULL: 'FULL', REDUCED: 'REDUCED', HIDDEN: 'HIDDEN' });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const publicBaseUrl = () => String(FRONTEND_URL || APP_BASE_URL || 'https://identifikte.app').replace(/\/$/, '');
const publicAssetUrl = (value) => {
  if (!value) return `${publicBaseUrl()}/identifikte-logo-fondo-oscuro.png`;
  try { return new URL(value, `${publicBaseUrl()}/`).toString(); } catch (_error) { return `${publicBaseUrl()}/identifikte-logo-fondo-oscuro.png`; }
};
const requestedAttribution = (event, organization) => {
  const raw = event?.branding || event?.settings?.branding || organization?.branding || {};
  const value = String(raw.attribution_mode || raw.attributionMode || raw.attribution || '').toUpperCase();
  return Object.values(ATTRIBUTION_MODES).includes(value) ? value : ATTRIBUTION_MODES.REDUCED;
};

const resolveEmailBrandViewModel = async ({ payload = {}, organizationId = null } = {}) => {
  let event = payload.event || null;
  const rawEventId = event?.id || event?.event_id || payload.eventId || payload.event_id || payload.registration?.event_id || null;
  const eventId = UUID_RE.test(String(rawEventId || '')) ? rawEventId : null;
  let organization = { name: null, branding: {} };
  if (eventId || organizationId) {
    const result = await db.query(
      `SELECT e.id, e.name, e.slug, e.organization_id, e.settings,
              o.name AS org_name, o.branding AS org_branding
         FROM events e JOIN organizations o ON o.id = e.organization_id
        WHERE ($1::uuid IS NULL OR e.id = $1::uuid)
          AND ($2::uuid IS NULL OR e.organization_id = $2::uuid) LIMIT 1`,
      [eventId, organizationId]
    );
    if (result.rows[0]) {
      const row = result.rows[0];
      event = { ...row, ...(event || {}) };
      organization = { name: row.org_name, branding: row.org_branding || {} };
    }
  }
  const whiteLabel = event?.organization_id ? await hasFeature(event.organization_id, event.id, 'WHITE_LABEL') : false;
  const resolvedBranding = resolveEffectiveBranding({ organization, event: event || {}, capabilities: { whiteLabel } });
  const attribution = whiteLabel ? requestedAttribution(event, organization) : ATTRIBUTION_MODES.FULL;
  return {
    logoUrl: publicAssetUrl(resolvedBranding.logo),
    logoAlt: resolvedBranding.logoAlt || resolvedBranding.eventName || resolvedBranding.organizationName || 'Identifikte',
    theme: resolvedBranding.theme,
    eventName: resolvedBranding.eventName || event?.name || null,
    organizationName: resolvedBranding.organizationName || organization.name || null,
    attribution,
    showPlatformAttribution: attribution !== ATTRIBUTION_MODES.HIDDEN,
    publicEventUrl: event?.slug ? `${publicBaseUrl()}/public/event/${encodeURIComponent(event.slug)}` : null,
    brandingSource: resolvedBranding.source,
  };
};

module.exports = { ATTRIBUTION_MODES, resolveEmailBrandViewModel, publicAssetUrl };
