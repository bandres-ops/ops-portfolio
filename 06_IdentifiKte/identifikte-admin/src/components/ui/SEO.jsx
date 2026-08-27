import React from 'react';
import { Helmet } from 'react-helmet-async';
import { resolvePublicMetadata } from '../../utils/publicMetadata';

export const SEO = ({ 
  title, 
  description, 
  image, 
  url, 
  type = 'website',
  favicon,
  eventData, // Optional for Schema.org Event JSON-LD
  branding,
  customDomain,
  pageType = 'DEFAULT',
}) => {
  const metadata = resolvePublicMetadata({
    title,
    description,
    image,
    url,
    favicon,
    eventData,
    branding,
    customDomain,
    pageType,
    type,
  });

  const schemaOrgJSONLD = eventData ? [
    {
      '@context': 'http://schema.org',
      '@type': 'Event',
      name: eventData.name,
      description: eventData.description || metadata.description,
      startDate: eventData.start_date,
      endDate: eventData.end_date,
      image: metadata.image,
      location: {
        '@type': 'Place',
        name: typeof eventData.location === 'object' ? eventData.location.name : eventData.location,
        address: typeof eventData.location === 'object' ? eventData.location.address : undefined,
      },
      organizer: {
        '@type': 'Organization',
        name: eventData.organization_name || metadata.siteName,
        url: metadata.canonicalUrl,
      }
    }
  ] : [];

  return (
    <Helmet>
      {/* Standard metadata */}
      <title>{metadata.title}</title>
      <meta name="description" content={metadata.description} />
      <meta name="robots" content={metadata.robots} />
      {metadata.canonicalUrl && <link rel="canonical" href={metadata.canonicalUrl} />}
      {metadata.favicon && <link rel="icon" href={metadata.favicon} />}

      {/* OpenGraph */}
      <meta property="og:title" content={metadata.title} />
      <meta property="og:description" content={metadata.description} />
      <meta property="og:image" content={metadata.image} />
      <meta property="og:url" content={metadata.canonicalUrl} />
      <meta property="og:type" content={metadata.type} />
      <meta property="og:site_name" content={metadata.siteName} />

      {/* Twitter Cards */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={metadata.title} />
      <meta name="twitter:description" content={metadata.description} />
      <meta name="twitter:image" content={metadata.image} />

      {/* Schema.org */}
      {schemaOrgJSONLD.length > 0 && (
        <script type="application/ld+json">
          {JSON.stringify(schemaOrgJSONLD)}
        </script>
      )}
    </Helmet>
  );
};
