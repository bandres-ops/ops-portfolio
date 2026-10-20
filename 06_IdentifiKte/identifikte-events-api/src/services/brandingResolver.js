const { DEFAULT_INPUT, resolveBrandTheme } = require('../utils/brandTheme');

const DEFAULT_LOGO = '/favicon.svg';
const value = (source, ...keys) => keys.map((key) => source?.[key]).find((candidate) => typeof candidate === 'string' && candidate.trim()) || null;
const THEME_FIELDS = Object.freeze(['primary', 'secondary', 'accent', 'background', 'surface', 'text']);
const HEX_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const safeThemeInput = (...inputs) => inputs.reduce((merged, input) => {
  const source = input && typeof input === 'object' ? input : {};
  for (const field of THEME_FIELDS) {
    const candidate = source[field];
    if (typeof candidate === 'string' && HEX_RE.test(candidate.trim())) merged[field] = candidate.trim();
  }
  return merged;
}, {});

const resolveEffectiveBranding = ({ organization = {}, event = {}, capabilities = {} } = {}) => {
  const orgBranding = organization.branding || {};
  const eventBranding = event.branding || event.settings?.branding || {};
  const orgTheme = orgBranding.theme || orgBranding;
  const eventTheme = eventBranding.theme || eventBranding;
  const themeInput = { ...DEFAULT_INPUT, ...safeThemeInput(orgTheme) };
  const allowedEventTheme = capabilities.whiteLabel !== false
    ? safeThemeInput(eventTheme)
    : safeThemeInput({ primary: eventTheme.primary, secondary: eventTheme.secondary, accent: eventTheme.accent });
  Object.assign(themeInput, allowedEventTheme);
  // The event settings logo is the canonical event-level value used by the
  // former public-experience editor. Keep nested branding as a compatibility
  // fallback for older records without overriding an explicitly saved logo.
  const eventLogo = value(event.settings, 'logo_url', 'logoUrl') || value(eventBranding, 'logo_url', 'logoUrl');
  const orgLogo = value(orgBranding, 'logo_url', 'logoUrl') || organization.logo_url;
  const eventImage = value(eventBranding, 'image_url', 'imageUrl', 'cover_url', 'coverUrl') || value(event.settings, 'coverUrl', 'cover_url');
  const orgImage = value(orgBranding, 'image_url', 'imageUrl', 'cover_url', 'coverUrl');
  const eventFavicon = value(eventBranding, 'favicon_url', 'faviconUrl', 'favicon');
  const orgFavicon = value(orgBranding, 'favicon_url', 'faviconUrl', 'favicon');
  const hasEventTheme = Object.keys(allowedEventTheme).length > 0;
  const hasOrgTheme = Object.keys(safeThemeInput(orgTheme)).length > 0;
  const source = eventLogo || eventImage || hasEventTheme ? 'EVENT' : orgLogo || orgImage || hasOrgTheme ? 'ORGANIZATION' : 'IDENTIFIKTE';
  return {
    source,
    logo: eventLogo || orgLogo || DEFAULT_LOGO,
    logoAlt: event.name || organization.name || 'IdentifiKTe',
    visualImage: eventImage || orgImage || null,
    favicon: eventFavicon || orgFavicon || eventLogo || orgLogo || DEFAULT_LOGO,
    theme: resolveBrandTheme(themeInput),
    organizationName: organization.name || null,
    eventName: event.name || null,
    brandingOwnerName: organization.name || null,
  };
};

module.exports = { DEFAULT_LOGO, resolveEffectiveBranding };
