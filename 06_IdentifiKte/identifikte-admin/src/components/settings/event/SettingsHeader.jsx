import { ExternalLink } from 'lucide-react';
export function SettingsHeader({ eventId }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-4xl font-bold tracking-tight text-text-primary">Configuración</h1>
        <p className="mt-1 text-lg text-text-secondary">
          Administrá la configuración y los accesos de este evento.
        </p>
      </div>
      <button
        type="button"
        onClick={() => window.open(`/event/${eventId}`, '_blank', 'noopener,noreferrer')}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover"
      >
        <ExternalLink size={16} />
        Ver evento
      </button>
    </header>
  );
}
