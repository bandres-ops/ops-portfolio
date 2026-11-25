import EventCommunicationFields from './EventCommunicationFields.jsx';
import { Card } from './Card.jsx';
import { Mail } from 'lucide-react';
import { Button } from '../../ui/Button';
export default function EventEmailPreview({ settings, setSettings, event, saving, save }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_27rem]">
      <EventCommunicationFields settings={settings} setSettings={setSettings} event={event} />
      <Card>
        <div className="p-6">
          <div className="flex items-center gap-3">
            <Mail className="text-text-secondary" />
            <div>
              <h2 className="text-xl font-bold text-text-primary">Vista previa del correo</h2>
              <p className="mt-1 text-sm text-text-secondary">Así se verá el correo de confirmación.</p>
            </div>
          </div>
          <article className="mt-6 overflow-hidden rounded-lg border border-border-subtle bg-background">
            <div className="border-b border-border-subtle px-5 py-4 text-sm leading-7 text-text-secondary">
              <p>
                De: <strong className="ml-3 text-text-primary">{settings.sender_name || event?.name}</strong>
              </p>
              <p>
                Para: <span className="ml-2">asistente@ejemplo.com</span>
              </p>
              <p>
                Asunto: <strong className="ml-2 text-text-primary">Tu registro ha sido confirmado</strong>
              </p>
            </div>
            <div className="p-7">
              <h3 className="text-2xl font-bold text-text-primary">{event?.name}</h3>
              <hr className="my-5 border-border-subtle" />
              <h4 className="text-lg font-bold text-text-primary">¡Tu registro está confirmado!</h4>
              <p className="mt-3 text-sm leading-6 text-text-secondary">
                Gracias por ser parte. Te esperamos para vivir juntos una gran experiencia.
              </p>
              {settings.custom_email_message && (
                <p className="mt-5 rounded-lg border border-border bg-surface-elevated p-4 text-sm text-text-primary">
                  {settings.custom_email_message}
                </p>
              )}
              <p className="mt-6 text-sm text-text-secondary">
                Nos vemos pronto,
                <br />
                Equipo {event?.name}
              </p>
            </div>
          </article>
        </div>
      </Card>
      <div className="xl:col-span-2 flex justify-end">
        <Button
          isLoading={saving}
          onClick={() =>
            save({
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
    </div>
  );
}
