const { DEFAULT_INPUT, resolveBrandTheme } = require('../utils/brandTheme');

const DEFAULT_LOGO = '/favicon.svg';
const value = (source, ...keys) => keys.map((key) => source?.[key]).find((candidate) => typeof candidate === 'string' && candidate.trim()) || null;

const resolveEffectiveBranding = ({ organization = {}, event = {}, capabilities = {} } = {}) => {
  const orgBranding = organization.branding || {};
  const eventBranding = event.branding || event.settings?.branding || {};
  const orgTheme = orgBranding.theme || orgBranding;
  const eventTheme = eventBranding.theme || eventBranding;
  const themeInput = { ...DEFAULT_INPUT, ...orgTheme };
  if (capabilities.whiteLabel !== false) Object.assign(themeInput, eventTheme);
  else Object.assign(themeInput, Object.fromEntries(['primary', 'secondary', 'accent'].filter((key) => eventTheme[key] !== undefined && eventTheme[key] !== null).map((key) => [key, eventTheme[key]])));
  const eventLogo = value(eventBranding, 'logo_url', 'logoUrl') || value(event.settings, 'logo_url', 'logoUrl');
  const orgLogo = value(orgBranding, 'logo_url', 'logoUrl') || organization.logo_url;
  const eventImage = value(eventBranding, 'image_url', 'imageUrl', 'cover_url', 'coverUrl') || value(event.settings, 'coverUrl', 'cover_url');
  const orgImage = value(orgBranding, 'image_url', 'imageUrl', 'cover_url', 'coverUrl');
  const source = eventLogo || eventImage || Object.keys(eventTheme).length ? 'EVENT' : orgLogo || orgImage || Object.keys(orgTheme).length ? 'ORGANIZATION' : 'IDENTIFIKTE';
  return {
    source,
    logo: eventLogo || orgLogo || DEFAULT_LOGO,
    logoAlt: event.name || organization.name || 'IdentifiKTe',
    visualImage: eventImage || orgImage || null,
    theme: resolveBrandTheme(themeInput),
    organizationName: organization.name || null,
    eventName: event.name || null,
    brandingOwnerName: organization.name || null,
  };
};

module.exports = { DEFAULT_LOGO, resolveEffectiveBranding };
