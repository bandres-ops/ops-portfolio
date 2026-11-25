import { Sidebar } from '../../layout/Sidebar';
import { SettingsHeader } from './SettingsHeader.jsx';
import { SettingsNav } from './SettingsNav.jsx';
import { Card } from './Card.jsx';
import { Input } from '../../ui/Input';
import { Lock } from 'lucide-react';
import { Mail } from 'lucide-react';
import { Button } from '../../ui/Button';
export function CommunicationPage({ eventId, event, settings, setSettings, saving, onSave, onTabChange }) {
  const sender = settings.sender_name || event?.name || 'Nombre del evento';
  const message = settings.custom_email_message || '¡Nos vemos en el evento!';
  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
          <div className="w-full px-6 py-7 md:px-9">
            <SettingsHeader eventId={eventId} />
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)_minmax(330px,0.55fr)]">
              <SettingsNav activeTab="communication" onTabChange={onTabChange} />
              <Card className="p-6">
                <div className="mb-7">
                  <h2 className="text-3xl font-bold text-text-primary">Comunicación</h2>
                  <p className="mt-1 text-base text-text-secondary">
                    Definí cómo se identifican los mensajes enviados desde este evento.
                  </p>
                </div>
                <div className="space-y-8">
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-text-primary">
                      Nombre del remitente
                    </span>
                    <Input
                      value={settings.sender_name}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          sender_name: e.target.value,
                        })
                      }
                      placeholder={event?.name || 'Nombre del evento'}
                    />
                    <span className="mt-2 block text-xs text-text-muted">
                      Es el nombre que verán los destinatarios en sus correos.
                    </span>
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-text-primary">
                      Correo de respuesta
                    </span>
                    <Input
                      type="email"
                      value={settings.email_sender}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          email_sender: e.target.value,
                        })
                      }
                      placeholder="hola@tu-evento.com"
                    />
                    <span className="mt-2 block text-xs text-text-muted">
                      Las respuestas a los correos del evento se enviarán a esta dirección.
                    </span>
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-text-primary">
                      Mensaje personalizado del evento
                    </span>
                    <textarea
                      maxLength={500}
                      value={settings.custom_email_message}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          custom_email_message: e.target.value,
                        })
                      }
                      placeholder="¡Nos vemos en el evento!"
                      className="min-h-28 w-full rounded-lg border border-border bg-input-background px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-primary"
                    />
                    <span className="mt-2 flex justify-between gap-4 text-xs text-text-muted">
                      <span>
                        Este mensaje se incluirá en el correo electrónico de confirmación de registro, debajo
                        de la información principal.
                      </span>
                      <span className="shrink-0">{settings.custom_email_message.length}/500</span>
                    </span>
                  </label>
                  <div className="flex items-center gap-4 rounded-xl border border-border-subtle bg-background/50 p-5 text-text-muted">
                    <Lock size={20} />
                    <span>
                      <strong className="text-text-secondary">Notificaciones por WhatsApp</strong> ·
                      Próximamente
                      <br />
                      <span className="text-sm">
                        Recibí notificaciones de nuevos registros en tu WhatsApp.
                      </span>
                    </span>
                  </div>
                </div>
              </Card>
              <Card className="p-6">
                <div className="flex items-center gap-3">
                  <Mail className="text-text-secondary" size={24} />
                  <div>
                    <h2 className="text-xl font-bold text-text-primary">Vista previa del correo</h2>
                    <p className="mt-1 text-sm text-text-secondary">
                      Así se verá el correo de confirmación para tus asistentes.
                    </p>
                  </div>
                </div>
                <article className="mt-6 overflow-hidden rounded-lg border border-border-subtle bg-background">
                  <div className="border-b border-border-subtle px-5 py-4 text-sm leading-7 text-text-secondary">
                    <p>
                      De: <strong className="ml-3 text-text-primary">{sender}</strong>
                    </p>
                    <p>
                      Para: <span className="ml-2">asistente@ejemplo.com</span>
                    </p>
                    <p>
                      Asunto:{' '}
                      <strong className="ml-2 text-text-primary">Tu registro ha sido confirmado</strong>
                    </p>
                  </div>
                  <div className="p-7">
                    <h3 className="text-2xl font-bold text-text-primary">{event?.name}</h3>
                    <hr className="my-5 border-border-subtle" />
                    <h4 className="text-lg font-bold text-text-primary">¡Tu registro está confirmado!</h4>
                    <p className="mt-3 text-sm leading-6 text-text-secondary">
                      Gracias por ser parte de {event?.name}. Te esperamos para vivir juntos una gran
                      experiencia.
                    </p>
                    <p className="mt-5 rounded-lg border border-border bg-surface-elevated p-4 text-sm text-text-primary">
                      {message}
                    </p>
                    <p className="mt-6 text-sm text-text-secondary">
                      Nos vemos pronto,
                      <br />
                      Equipo {event?.name}
                    </p>
                  </div>
                </article>
              </Card>
            </div>
          </div>
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-4 border-t border-border-subtle bg-background px-6 py-5 md:px-9">
          <p className="hidden text-sm text-text-secondary md:block">
            Los cambios se aplicarán a todos los correos de este evento.
          </p>
          <div className="ml-auto flex gap-3">
            <Button variant="secondary" onClick={() => onTabChange('general')}>
              Cancelar
            </Button>
            <Button
              isLoading={saving}
              onClick={() =>
                onSave({
                  sender_name: settings.sender_name,
                  email_sender: settings.email_sender,
                  custom_email_message: settings.custom_email_message,
                  whatsapp_enabled: settings.whatsapp_enabled,
                })
              }
            >
              Guardar cambios
            </Button>
          </div>
        </footer>
      </main>
    </div>
  );
}
