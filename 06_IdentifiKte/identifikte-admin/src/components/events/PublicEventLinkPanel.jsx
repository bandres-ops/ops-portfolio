import { useState } from 'react';
import { Check, Copy, ExternalLink, Share2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useConfirm } from '../../context/ConfirmContext';

const getPublicEventUrl = (slug) => {
  const configuredOrigin = String(import.meta.env.VITE_PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
  const isAdminProductionHost = typeof window !== 'undefined'
    && window.location.hostname === 'admin.identifikte.app';
  let configuredAdminHost = false;
  try {
    configuredAdminHost = new URL(configuredOrigin).hostname === 'admin.identifikte.app';
  } catch {
    // An empty or invalid optional origin falls back to the current public host.
  }
  const origin = isAdminProductionHost || configuredAdminHost
    ? 'https://identifikte.app'
    : configuredOrigin || (typeof window !== 'undefined' ? window.location.origin : '');
  return slug ? `${origin}/public/event/${encodeURIComponent(slug)}` : '';
};

export default function PublicEventLinkPanel({ slug, status, registrationMode, eventId, created = false, onDismiss, className = '', compact = false }) {
  const [copied, setCopied] = useState(false);
  const navigate = useNavigate();
  const confirm = useConfirm();
  const url = getPublicEventUrl(slug);
  if (!url) return null;
  const isPublic = status === 'active' || status === 'finished';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      await confirm({
        title: 'Copiá el enlace público',
        description: 'Seleccioná el enlace y copialo manualmente.',
        prompt: true,
        promptLabel: 'Enlace público del evento',
        promptInitialValue: url,
        confirmLabel: 'Listo',
        cancelLabel: 'Cerrar',
      });
    }
  };
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Evento IdentifiKte', url }); } catch (error) {
        if (error?.name !== 'AbortError') await copy();
      }
    } else await copy();
  };
  if (compact) return <section aria-label="Enlace público del evento" className={`border-y border-border-subtle py-3 ${className}`}>
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
      <p className="shrink-0 text-xs font-semibold text-text-secondary lg:w-28">URL de la página</p>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-lg border border-border-subtle bg-surface/70 p-1.5">
        <p className="min-w-0 flex-1 truncate px-2 text-sm text-text-primary" title={url}>{url}</p>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          <button type="button" onClick={copy} disabled={!isPublic} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border bg-background/70 px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50">
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copiado' : 'Copiar'}
          </button>
          <a aria-disabled={!isPublic} href={isPublic ? url : undefined} target={isPublic ? '_blank' : undefined} rel="noreferrer" className={`inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary ${isPublic ? 'hover:bg-surface-hover' : 'pointer-events-none opacity-50'}`}>Abrir página pública <ExternalLink size={14} /></a>
          <button type="button" onClick={share} disabled={!isPublic} aria-label="Compartir enlace público" className="inline-flex min-h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-brand-primary hover:bg-brand-primary/10 disabled:cursor-not-allowed disabled:opacity-50"><Share2 size={15} /><span className="hidden 2xl:inline">Compartir</span></button>
        </div>
      </div>
    </div>
    <p className="mt-2 text-xs text-text-muted">{isPublic ? 'El enlace abre la página pública del evento.' : 'El evento está en borrador. La página y las inscripciones estarán disponibles al publicarlo.'}</p>
  </section>;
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
        {created && registrationMode === 'custom' && eventId && <button type="button" onClick={() => navigate(`/event/${eventId}/public-page?tab=registration`)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-brand-primary/40 px-3 text-sm font-semibold text-brand-primary">Configurar formulario</button>}
        {created && onDismiss && <button type="button" onClick={onDismiss} aria-label="Cerrar confirmación de evento creado" className="rounded-lg px-3 text-sm text-text-secondary hover:bg-surface-hover">Cerrar</button>}
      </div>
    </div>
  </section>;
}
