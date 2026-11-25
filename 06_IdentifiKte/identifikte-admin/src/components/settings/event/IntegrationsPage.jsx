import EventIntegrationConnections from './EventIntegrationConnections.jsx';
import { Sidebar } from '../../layout/Sidebar';
import { SettingsHeader } from './SettingsHeader.jsx';
import { SettingsNav } from './SettingsNav.jsx';
import { Card } from './Card.jsx';
import PageErrorBanner from '../../PageErrorBanner';
import { PageLoader } from '../../ui/PageLoader';
import { Link2 } from 'lucide-react';
import { Check } from 'lucide-react';
import { Button } from '../../ui/Button';
import { ArrowRight } from 'lucide-react';

export function IntegrationsPage({ eventId, status, allowed, retry, toast, onTabChange }) {
  const activity = [
    ['Webhook entregado', 'Hoy, 14:32', 'Inscripción confirmada · https://api.miempresa.com/...', true],
    ['Error en la entrega', 'Hoy, 11:18', 'Pago acreditado · https://webhooks.sistemas.com/...', false],
    ['Webhook entregado', 'Ayer, 16:05', 'Asistencia registrada · https://api.miempresa.com/...', true],
  ];
  const webhooks = [
    [
      'https://api.miempresa.com/webhooks/identifikte',
      ['Inscripción confirmada', 'Pago acreditado', 'Asistencia registrada'],
    ],
    [
      'https://webhooks.sistemas.com/eventos/operacion',
      ['Inscripción confirmada', 'Pago acreditado', 'Asistencia registrada'],
    ],
  ];
  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
        <div className="w-full px-6 py-8 md:px-9">
          <SettingsHeader eventId={eventId} />

          {status === 'error' || status !== 'ready' ? (
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)]">
              <SettingsNav activeTab="integrations" onTabChange={onTabChange} />
              <Card className="flex min-h-[520px] items-center justify-center p-6">
                {status === 'error' ? (
                  <PageErrorBanner
                    message="No pudimos verificar el acceso a Integraciones."
                    onRetry={retry}
                  />
                ) : (
                  <PageLoader text="Verificando acceso a Integraciones..." />
                )}
              </Card>
            </div>
          ) : !allowed ? (
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)]">
              <SettingsNav activeTab="integrations" onTabChange={onTabChange} />
              <Card className="min-h-[610px] p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-text-primary">Integraciones</h2>
                    <p className="mt-1 text-base text-text-secondary">
                      Conectá este evento con herramientas externas.
                    </p>
                  </div>
                  <span className="rounded-full border border-warning/50 bg-warning/10 px-4 py-2 text-sm font-semibold text-warning">
                    ♛ Plan actual: Pro
                  </span>
                </div>
                <div className="flex min-h-[570px] flex-col items-center justify-center py-12 text-center">
                  <span className="flex h-24 w-24 items-center justify-center rounded-2xl border border-brand-primary/35 bg-brand-primary/10 text-brand-primary shadow-[0_0_35px_rgba(16,185,129,.14)]">
                    <Link2 size={45} />
                  </span>
                  <h3 className="mt-7 text-3xl font-bold tracking-tight text-text-primary">
                    Integraciones avanzadas para tu evento
                  </h3>
                  <p className="mt-3 max-w-2xl text-lg leading-7 text-text-secondary">
                    Con Enterprise podés conectar sistemas externos mediante webhooks y API.
                  </p>
                  <ul className="mt-8 space-y-5 text-left text-base text-text-primary">
                    {[
                      [
                        'Webhooks para eventos del registro',
                        'Recibí en tiempo real la información de nuevos asistentes.',
                      ],
                      [
                        'Claves API por evento',
                        'Integrá con tus propias herramientas de forma simple y segura.',
                      ],
                      ['Conexiones seguras', 'Tus datos siempre protegidos con los más altos estándares.'],
                    ].map(([title, detail]) => (
                      <li key={title} className="flex gap-4">
                        <Check
                          size={22}
                          className="mt-0.5 shrink-0 rounded-full bg-brand-primary/20 p-1 text-brand-primary"
                        />
                        <span>
                          <strong className="block">{title}</strong>
                          <span className="mt-1 block text-sm text-text-secondary">{detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Button
                    className="mt-10 min-w-64"
                    onClick={() => toast.info('Contactá a tu asesor para habilitar Enterprise.')}
                  >
                    ♛ Ver Enterprise <ArrowRight size={18} />
                  </Button>
                  <button
                    type="button"
                    className="mt-5 text-sm font-semibold text-brand-primary hover:underline"
                    onClick={() => toast.info('Consultá los planes disponibles con tu asesor.')}
                  >
                    Comparar planes
                  </button>
                </div>
              </Card>
            </div>
          ) : (
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)_330px]">
              <SettingsNav activeTab="integrations" onTabChange={onTabChange} />
              <EventIntegrationConnections toast={toast} webhooks={webhooks} />
              <Card className="h-fit p-6">
                <h2 className="text-xl font-bold text-text-primary">Actividad reciente</h2>
                <p className="mt-1 text-sm text-text-secondary">Últimas entregas de webhooks.</p>
                <div className="mt-5 space-y-5 border-t border-border-subtle pt-5">
                  {activity.map(([title, time, text, success]) => (
                    <article
                      key={`${title}-${time}`}
                      className="border-b border-border-subtle pb-5 last:border-0"
                    >
                      <div
                        className={`flex items-center justify-between gap-3 text-sm font-semibold ${
                          success ? 'text-success' : 'text-danger'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <i
                            className={`h-2.5 w-2.5 rounded-full ${
                              success ? 'bg-brand-primary' : 'bg-danger'
                            }`}
                          />
                          {title}
                        </span>
                        <span className="font-normal text-text-muted">{time}</span>
                      </div>
                      <p className="mt-2 text-sm leading-5 text-text-secondary">{text}</p>
                    </article>
                  ))}
                </div>
                <button
                  type="button"
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-primary hover:underline"
                >
                  Ver toda la actividad <ArrowRight size={16} />
                </button>
              </Card>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
