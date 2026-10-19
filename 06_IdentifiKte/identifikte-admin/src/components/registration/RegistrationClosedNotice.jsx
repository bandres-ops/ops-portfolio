import { CalendarCheck2, ExternalLink } from 'lucide-react';

const CHANNEL_LABELS = {
  website: 'Sitio oficial',
  instagram: 'Instagram',
  facebook: 'Facebook',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  x: 'X',
  twitter: 'X / Twitter',
};

const safeLinks = (socialLinks = {}) => Object.entries(socialLinks)
  .filter(([channel, value]) => CHANNEL_LABELS[channel] && typeof value === 'string')
  .map(([channel, value]) => {
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) ? { channel, url: url.toString() } : null;
    } catch {
      return null;
    }
  })
  .filter(Boolean);

export function RegistrationClosedNotice({ organizationName, logoUrl, logoAlt, socialLinks = {} }) {
  const links = safeLinks(socialLinks);

  return (
    <section
      aria-labelledby="registration-closed-title"
      role="status"
      className="mx-auto flex w-full flex-col items-center rounded-3xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-5 py-10 text-center shadow-xl sm:px-10 sm:py-14"
    >
      {logoUrl && <img src={logoUrl} alt={logoAlt || organizationName} className="mb-6 h-16 max-w-48 object-contain" />}
      <div className="mb-5 grid h-14 w-14 place-items-center rounded-full bg-[var(--brand-primary)]/10 text-[var(--brand-primary)]">
        <CalendarCheck2 size={28} aria-hidden="true" />
      </div>
      <p className="mb-2 text-xs font-bold uppercase tracking-[.16em] text-[var(--brand-primary)]">Inscripciones cerradas</p>
      <h2 id="registration-closed-title" className="text-2xl font-black leading-tight text-[var(--brand-text)] sm:text-3xl">
        ¡Este evento ya finalizó!
      </h2>
      <div className="mt-4 max-w-xl space-y-2 text-sm leading-6 text-[var(--brand-text-muted)] sm:text-base">
        <p>Gracias por acompañarnos y formar parte de esta experiencia.</p>
        <p>Te esperamos en nuestro próximo encuentro.</p>
        <p>
          Seguí los canales oficiales de <strong className="font-semibold text-[var(--brand-text)]">{organizationName || 'la organización'}</strong>
          {' '}para enterarte de nuestros próximos eventos y novedades.
        </p>
      </div>
      {links.length > 0 && (
        <nav aria-label={`Canales oficiales de ${organizationName || 'la organización'}`} className="mt-7 flex flex-wrap justify-center gap-3">
          {links.map(({ channel, url }) => (
            <a
              key={channel}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--brand-border)] px-4 py-2 text-sm font-semibold text-[var(--brand-primary)] transition hover:bg-[var(--brand-primary)]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-focus)]"
            >
              {CHANNEL_LABELS[channel]} <ExternalLink size={14} aria-hidden="true" />
            </a>
          ))}
        </nav>
      )}
    </section>
  );
}

export default RegistrationClosedNotice;
