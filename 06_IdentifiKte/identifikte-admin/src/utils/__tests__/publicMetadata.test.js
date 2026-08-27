import { describe, expect, it } from 'vitest';
import { resolvePublicMetadata } from '../publicMetadata';

describe('resolvePublicMetadata', () => {
  it('uses the verified custom domain for the canonical URL', () => {
    const metadata = resolvePublicMetadata({
      title: 'Peregrinación',
      eventData: { name: 'Peregrinación' },
      branding: { organizationName: 'Organización Norte' },
      customDomain: { domain: 'events.example.com', status: 'ACTIVE' },
      origin: 'https://admin.identifikte.app',
      pathname: '/public/event/peregrinacion',
    });

    expect(metadata.canonicalUrl).toBe('https://events.example.com/public/event/peregrinacion');
    expect(metadata.siteName).toBe('Organización Norte');
  });

  it('does not use an unverified domain', () => {
    const metadata = resolvePublicMetadata({
      title: 'Evento',
      customDomain: { domain: 'events.example.com', status: 'PENDING' },
      origin: 'https://admin.identifikte.app',
      pathname: '/public/event/evento',
    });

    expect(metadata.canonicalUrl).toBe('https://admin.identifikte.app/public/event/evento');
  });

  it('marks private ticket metadata as noindex', () => {
    const metadata = resolvePublicMetadata({ title: 'Ticket', pageType: 'TICKET' });

    expect(metadata.robots).toBe('noindex, nofollow');
  });
});
