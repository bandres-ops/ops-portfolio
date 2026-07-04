import React from 'react';
import { Helmet } from 'react-helmet-async';

export const SEO = ({ 
  title, 
  description, 
  image, 
  url, 
  type = 'website',
  favicon,
  eventData // Optional for Schema.org Event JSON-LD
}) => {
  const siteName = 'IdentifiKte';
  const defaultImage = 'https://identifikte.com/default-og-image.png'; // Placeholder fallback
  const fullTitle = title ? `${title} | ${siteName}` : siteName;

  const schemaOrgJSONLD = eventData ? [
    {
      '@context': 'http://schema.org',
      '@type': 'Event',
      name: eventData.name,
      description: eventData.description || description,
      startDate: eventData.start_date,
      endDate: eventData.end_date,
      image: image || defaultImage,
      location: {
        '@type': 'Place',
        name: typeof eventData.location === 'object' ? eventData.location.name : eventData.location,
        address: typeof eventData.location === 'object' ? eventData.location.address : undefined,
      },
      organizer: {
        '@type': 'Organization',
        name: eventData.organization_name || siteName,
        url: url,
      }
    }
  ] : [];

  return (
    <Helmet>
      {/* Standard metadata */}
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {canonicalUrl && <link rel="canonical" href={canonicalUrl} />}
      {favicon && <link rel="icon" href={favicon} />}

      {/* OpenGraph */}
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image || defaultImage} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={siteName} />

      {/* Twitter Cards */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image || defaultImage} />

      {/* Schema.org */}
      {schemaOrgJSONLD.length > 0 && (
        <script type="application/ld+json">
          {JSON.stringify(schemaOrgJSONLD)}
        </script>
      )}
    </Helmet>
  );
};

// Help variable fix
const canonicalUrl = url; // extracted so the jsx works fine
