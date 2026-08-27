const DEFAULT_SITE_NAME = 'IDENTIFIKTE';
const DEFAULT_IMAGE = '/default-og-image.png';

const toAbsoluteUrl = (value, origin) => {
  if (!value) return '';
  try {
    return new URL(value, origin).toString();
  } catch (_error) {
    return '';
  }
};

const safeText = (value, fallback = '') => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text || fallback;
};

const verifiedDomainOrigin = (customDomain) => {
  const domain = customDomain?.status === 'ACTIVE'
    ? String(customDomain.domain || '').trim().toLowerCase()
    : '';
  if (!domain || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain)) {
    return '';
  }
  return `https://${domain}`;
};

/**
 * Builds all public document metadata from the already-resolved branding.
 * It intentionally does not resolve plan or branding fallbacks itself.
 */
export const resolvePublicMetadata = ({
  title,
  description,
  image,
  url,
  favicon,
  eventData,
  branding = {},
  customDomain = null,
  pageType = 'PUBLIC_EVENT',
  origin = typeof window !== 'undefined' ? window.location.origin : 'https://identifikte.com',
  pathname = typeof window !== 'undefined' ? window.location.pathname : '/',
  type = 'website',
}) => {
  const eventName = safeText(eventData?.name || title, DEFAULT_SITE_NAME);
  const siteName = safeText(branding.organizationName, DEFAULT_SITE_NAME);
  const resolvedTitle = safeText(title, eventName);
  const fullTitle = resolvedTitle.includes('|') ? resolvedTitle : `${resolvedTitle} | ${siteName}`;
  const resolvedDescription = safeText(description || eventData?.description, `Registrate en ${eventName}.`);
  const resolvedImage = toAbsoluteUrl(image || branding.visualImage || branding.logo || DEFAULT_IMAGE, origin);
  const resolvedFavicon = toAbsoluteUrl(favicon || branding.favicon || branding.logo, origin);
  const canonicalOrigin = verifiedDomainOrigin(customDomain);
  const canonicalUrl = canonicalOrigin
    ? `${canonicalOrigin}${pathname || '/'}`
    : (url || `${origin}${pathname || '/'}`);
  const noIndex = pageType === 'TICKET' || pageType === 'QR' || pageType === 'PRIVATE';

  return {
    title: fullTitle,
    description: resolvedDescription,
    image: resolvedImage,
    favicon: resolvedFavicon,
    canonicalUrl: toAbsoluteUrl(canonicalUrl, origin),
    type,
    siteName,
    robots: noIndex ? 'noindex, nofollow' : 'index, follow',
    eventName,
  };
};

export default resolvePublicMetadata;
