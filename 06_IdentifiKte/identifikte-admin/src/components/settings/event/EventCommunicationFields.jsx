import { Card } from './Card.jsx';
import { Input } from '../../ui/Input';
import { Lock } from 'lucide-react';
export default function EventCommunicationFields({ settings, setSettings, event }) {
  return (
    <Card>
      <div className="space-y-7 p-6">
        <div>
          <label className="mb-2 block text-sm font-semibold text-text-primary">Nombre del remitente</label>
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
          <p className="mt-2 text-xs text-text-muted">
            Es el nombre que verán los destinatarios en sus correos.
          </p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold text-text-primary">Correo de respuesta</label>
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
          <p className="mt-2 text-xs text-text-muted">
            Las respuestas a los correos del evento se enviarán a esta dirección.
          </p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold text-text-primary">
            Mensaje personalizado del evento
          </label>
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
            className="min-h-32 w-full rounded-lg border border-border bg-input-background px-4 py-3 text-sm text-text-primary outline-none focus:border-brand-primary"
          />
          <p className="mt-2 text-right text-xs text-text-muted">
            {settings.custom_email_message.length}/500
          </p>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-border-subtle bg-background/50 p-5 text-text-muted">
          <Lock size={20} />
          <span>
            <strong className="text-text-secondary">Notificaciones por WhatsApp</strong> · Próximamente
            <br />
            <span className="text-sm">Recibí notificaciones de nuevos registros en tu WhatsApp.</span>
          </span>
        </div>
      </div>
    </Card>
  );
}
