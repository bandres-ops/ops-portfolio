import { useState } from 'react';
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react';

const getPublicEventUrl = (slug) => {
  const configuredOrigin = String(import.meta.env.VITE_ADMIN_APP_URL || '').trim().replace(/\/$/, '');
  const origin = configuredOrigin || (typeof window !== 'undefined' ? window.location.origin : '');
  return slug ? `${origin}/public/event/${encodeURIComponent(slug)}` : '';
};

export default function PublicEventLinkPanel({ slug, className = '' }) {
  const [copied, setCopied] = useState(false);
  const url = getPublicEventUrl(slug);
  if (!url) return null;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Copiá el enlace público del evento:', url);
    }
  };
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Evento IdentifiKte', url }); } catch (error) {
        if (error?.name !== 'AbortError') await copy();
      }
    } else await copy();
  };
  return <section aria-label="Enlace público del evento" className={`rounded-2xl border border-brand-primary/25 bg-brand-primary/[0.06] p-4 ${className}`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold text-text-primary">Enlace público del evento</h2>
        <p className="mt-1 break-all text-sm text-text-secondary">{url}</p>
        <p className="mt-1 text-xs text-text-muted">Compartí esta página para mostrar la información y recibir inscripciones.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-hover">
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copiado' : 'Copiar enlace'}
        </button>
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-hover">Abrir <ExternalLink size={15} /></a>
        <button type="button" onClick={share} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand-primary px-3 text-sm font-semibold text-white hover:brightness-110"><Share2 size={16} /> Compartir</button>
      </div>
    </div>
  </section>;
}
