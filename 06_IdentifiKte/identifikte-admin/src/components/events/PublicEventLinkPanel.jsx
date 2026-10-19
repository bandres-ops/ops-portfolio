import { useState } from 'react';
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const getPublicEventUrl = (slug) => {
  const configuredOrigin = String(import.meta.env.VITE_ADMIN_APP_URL || '').trim().replace(/\/$/, '');
  const origin = configuredOrigin || (typeof window !== 'undefined' ? window.location.origin : '');
  return slug ? `${origin}/public/event/${encodeURIComponent(slug)}` : '';
};

export default function PublicEventLinkPanel({ slug, status, registrationMode, eventId, created = false, onDismiss, className = '' }) {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const url = getPublicEventUrl(slug);
  if (!url) return null;
  const isPublic = status === 'active' || status === 'finished';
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
  return <section aria-label="Enlace público del evento" className={`rounded-2xl border ${created ? 'border-brand-primary/50 bg-brand-primary/[0.1] p-5' : 'border-brand-primary/25 bg-brand-primary/[0.06] p-4'} ${className}`}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <h2 className={`${created ? 'text-lg' : ''} font-semibold text-text-primary`}>{created ? '¡Evento creado! Compartí tu evento' : 'Enlace público del evento'}</h2>
        <p className="mt-1 break-all text-sm text-text-secondary">{url}</p>
        <p className="mt-1 text-xs text-text-muted">{isPublic ? 'Compartí esta página para mostrar la información y recibir inscripciones.' : 'El evento está en borrador. La página y las inscripciones no estarán disponibles hasta que se publique.'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} disabled={!isPublic} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50">
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copiado' : 'Copiar enlace'}
        </button>
        <a aria-disabled={!isPublic} href={isPublic ? url : undefined} target={isPublic ? '_blank' : undefined} rel="noreferrer" className={`inline-flex min-h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium ${isPublic ? 'hover:bg-surface-hover' : 'pointer-events-none opacity-50'}`}>Abrir página pública <ExternalLink size={15} /></a>
        <button type="button" onClick={share} disabled={!isPublic} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand-primary px-3 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"><Share2 size={16} /> Compartir</button>
        {created && registrationMode === 'custom' && eventId && <button type="button" onClick={() => navigate(`/event/${eventId}/forms`)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-brand-primary/40 px-3 text-sm font-semibold text-brand-primary">Configurar formulario</button>}
        {created && onDismiss && <button type="button" onClick={onDismiss} aria-label="Cerrar confirmación de evento creado" className="rounded-lg px-3 text-sm text-text-secondary hover:bg-surface-hover">Cerrar</button>}
      </div>
    </div>
  </section>;
}
