import PageErrorBanner from '../../PageErrorBanner';
import { Card } from './Card.jsx';
import { Link2 } from 'lucide-react';
import { Check } from 'lucide-react';
import UpgradeCard from '../../entitlements/UpgradeCard';
import { Button } from '../../ui/Button';
import { Webhook } from 'lucide-react';
import { KeyRound } from 'lucide-react';
import { Lock } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
export function Integrations({ status, allowed, retry, toast }) {
  if (status === 'error')
    return <PageErrorBanner message="No pudimos verificar el acceso a Integraciones." onRetry={retry} />;
  if (status !== 'ready')
    return <Card className="p-8 text-sm text-text-secondary">Verificando acceso a Integraciones...</Card>;
  if (!allowed)
    return (
      <div className="flex min-h-[510px] items-center justify-center px-4">
        <div className="max-w-md text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-brand-primary/20 bg-brand-primary/10 text-brand-primary">
            <Link2 size={36} />
          </div>
          <h2 className="mt-7 text-2xl font-bold tracking-tight text-text-primary">
            Integraciones avanzadas para tu evento
          </h2>
          <p className="mt-3 text-base leading-7 text-text-secondary">
            Con Enterprise podés conectar sistemas externos mediante webhooks y API.
          </p>
          <ul className="mx-auto mt-7 w-fit space-y-3 text-left text-sm text-text-primary">
            {[
              'Webhooks para eventos del registro',
              'Claves API por evento',
              'Conexiones seguras con tus sistemas',
            ].map((x) => (
              <li key={x} className="flex items-center gap-3">
                <Check className="text-brand-primary" size={19} />
                {x}
              </li>
            ))}
          </ul>
          <UpgradeCard
            className="mt-8 text-left"
            compact
            title="Integraciones Enterprise"
            description="Accedé a webhooks y credenciales por evento para conectar tu operación."
            icon={Link2}
          />
        </div>
      </div>
    );
  const activity = [
    ['Entrega exitosa', 'Hoy, 14:32', 'Se notificó una inscripción confirmada.'],
    ['Entrega exitosa', 'Hoy, 11:05', 'Se notificó un pago acreditado.'],
    ['Entrega fallida', 'Hoy, 09:18', 'Se reintentará automáticamente.'],
  ];
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_25rem]">
      <div className="space-y-6">
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border-subtle px-6 py-6">
            <div>
              <h2 className="text-xl font-bold text-text-primary">Webhooks</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-text-secondary">
                Recibí notificaciones en tiempo real cuando sucedan eventos importantes en tu evento.
              </p>
            </div>
            <Button
              onClick={() => toast.info('Administrá endpoints desde Integraciones de la organización.')}
            >
              <Webhook size={16} />
              Crear webhook
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="border-b border-border-subtle text-xs text-text-muted">
                <tr>
                  <th className="px-6 py-4 font-medium">URL</th>
                  <th className="px-4 py-4 font-medium">EVENTOS SUSCRITOS</th>
                  <th className="px-4 py-4 font-medium">ESTADO</th>
                  <th className="px-6 py-4" />
                </tr>
              </thead>
              <tbody>
                {['https://api.tu-equipo.com/webhooks', 'https://hooks.automatiza.io/eventos'].map(
                  (url, i) => (
                    <tr key={url} className="border-b border-border-subtle last:border-0">
                      <td className="max-w-52 truncate px-6 py-5 font-medium text-text-primary">{url}</td>
                      <td className="px-4 py-5">
                        <span className="rounded-lg bg-surface-elevated px-2.5 py-1.5 text-xs text-text-secondary">
                          {i ? 'Pago acreditado' : 'Inscripción confirmada'}
                        </span>
                      </td>
                      <td className="px-4 py-5">
                        <span className="inline-flex items-center gap-2 text-success">
                          <span className="h-2 w-2 rounded-full bg-brand-primary" />
                          Activo
                        </span>
                      </td>
                      <td className="px-6 py-5 text-right text-text-muted">•••</td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <div className="p-6">
            <h2 className="text-xl font-bold text-text-primary">API del evento</h2>
            <p className="mt-1 text-sm text-text-secondary">
              Usá esta clave para acceder a la API de este evento y consultar información en tiempo real.
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <div className="flex h-12 flex-1 items-center rounded-lg border border-border bg-input-background px-4 font-mono text-sm tracking-[0.2em] text-text-muted">
                ••••••••••••••••••••••••
              </div>
              <Button
                variant="secondary"
                onClick={() =>
                  toast.info('La clave se administra desde las integraciones de la organización.')
                }
              >
                <KeyRound size={16} />
                Copiar
              </Button>
            </div>
            <p className="mt-4 flex items-center gap-2 text-xs text-text-muted">
              <Lock size={14} />
              Mantené esta clave en un lugar seguro. No la compartas públicamente.
            </p>
          </div>
        </Card>
      </div>
      <aside>
        <Card>
          <div className="p-6">
            <h2 className="text-xl font-bold text-text-primary">Actividad reciente</h2>
            <p className="mt-1 text-sm text-text-secondary">Últimas entregas de webhooks de este evento.</p>
            <div className="mt-5 space-y-5 border-t border-border-subtle pt-5">
              {activity.map(([state, time, text]) => (
                <div key={time} className="border-b border-border-subtle pb-5 last:border-0">
                  <div
                    className={`flex justify-between gap-3 text-sm font-semibold ${
                      state === 'Entrega fallida' ? 'text-danger' : 'text-success'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          state === 'Entrega fallida' ? 'bg-danger' : 'bg-brand-primary'
                        }`}
                      />
                      {state}
                    </span>
                    <span className="font-normal text-text-muted">{time}</span>
                  </div>
                  <p className="mt-2 text-sm leading-5 text-text-secondary">{text}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-primary"
            >
              Ver toda la actividad <ArrowRight size={16} />
            </button>
          </div>
        </Card>
      </aside>
    </div>
  );
}
