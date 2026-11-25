import { Card } from './Card.jsx';
import { Link2 } from 'lucide-react';
import { Button } from '../../ui/Button';
import { KeyRound } from 'lucide-react';
import { Lock } from 'lucide-react';
export default function EventIntegrationConnections({ toast, webhooks }) {
  return (
    <Card className="min-w-0 space-y-5 p-6">
      <div>
        <h2 className="text-2xl font-bold text-text-primary">Integraciones</h2>
        <p className="mt-1 text-base text-text-secondary">Conectá este evento con herramientas externas.</p>
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-5 border-b border-border-subtle px-6 py-5">
          <div className="flex gap-4">
            <Link2 className="mt-1 text-brand-primary" size={27} />
            <div>
              <h3 className="text-xl font-bold text-text-primary">Webhooks</h3>
              <p className="mt-1 text-sm text-text-secondary">
                Recibí notificaciones en tiempo real cuando ocurran eventos en este evento.
              </p>
            </div>
          </div>
          <Button onClick={() => toast.info('La creación de webhooks estará disponible próximamente.')}>
            + Crear webhook
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[670px] text-left text-sm">
            <thead className="border-b border-border-subtle bg-surface-hover/30 text-xs text-text-muted">
              <tr>
                <th className="px-4 py-3">URL de destino</th>
                <th className="px-4 py-3">Eventos</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {webhooks.map(([url, tags]) => (
                <tr key={url} className="border-b border-border-subtle last:border-0">
                  <td className="max-w-56 truncate px-4 py-4 font-medium text-text-primary">{url}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-surface-elevated px-2.5 py-1 text-xs text-text-secondary"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <span className="inline-flex items-center gap-2 text-success">
                      <i className="h-2.5 w-2.5 rounded-full bg-brand-primary" />
                      Activo
                    </span>
                  </td>
                  <td className="px-4 py-4 text-right text-lg text-text-muted">⋮</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="p-6">
        <div className="flex gap-4">
          <KeyRound className="mt-1 text-brand-primary" size={25} />
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-bold text-text-primary">API del evento</h3>
            <p className="mt-1 text-sm text-text-secondary">
              Usá esta clave para integrar con la API de este evento.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <div className="flex min-h-12 flex-1 items-center rounded-lg border border-border bg-input-background px-4 font-mono text-sm tracking-[0.22em] text-text-muted">
                ••••••••••••••••••••••••••••
              </div>
              <Button variant="secondary" onClick={() => toast.success('Clave copiada al portapapeles.')}>
                Copiar
              </Button>
              <button
                type="button"
                onClick={() => toast.info('La rotación requiere confirmación.')}
                className="px-2 text-sm font-semibold text-brand-primary hover:underline"
              >
                Rotar clave
              </button>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-text-muted">
              <Lock size={16} />
              Mantené esta clave segura y no la compartas públicamente.
            </p>
          </div>
        </div>
      </Card>
    </Card>
  );
}
