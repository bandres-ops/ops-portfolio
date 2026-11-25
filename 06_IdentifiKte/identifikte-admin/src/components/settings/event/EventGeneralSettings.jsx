import { Card } from './Card.jsx';
import { Row } from './Row.jsx';
import { Activity } from 'lucide-react';
import { getEventAdministrativeStatusLabel } from '../../../utils/eventCompletion';
import { getEventTemporalStatusLabel } from '../../../utils/eventCompletion';
import { getEventRegistrationStatusLabel } from '../../../utils/eventCompletion';
import { ChevronRight } from 'lucide-react';
import { ScanLine } from 'lucide-react';
import { getScannerPreferences } from '../../../utils/scannerPreferences';
import { ClipboardCheck } from 'lucide-react';
import { UsersRound } from 'lucide-react';
import EmergencyControlsSection from '../EmergencyControlsSection';
export default function EventGeneralSettings({
  toast,
  event,
  setScannerFacingMode,
  eventId,
  setScannerSettingsOpen,
  navigate,
}) {
  return (
    <Card className="p-7 md:p-8">
      <div className="space-y-7">
        <div>
          <h2 className="text-3xl font-bold text-text-primary">General</h2>
          <p className="mt-1 text-base text-text-secondary">Configuraciones principales del evento.</p>
          <h3 className="mt-8 text-xl font-bold text-text-primary">Estado del evento</h3>
          <Card className="mt-3">
            <Row
              icon={Activity}
              title="Estado del evento"
              description="Controlá la disponibilidad y visibilidad del evento."
              onClick={() => toast.info('El estado se administra desde el panel principal.')}
              action={
                <span className="inline-flex items-center gap-3">
                  <span className="rounded-full border border-brand-primary/50 bg-brand-primary/10 px-5 py-2 text-sm font-bold text-brand-primary">
                    {getEventAdministrativeStatusLabel(event?.status)}
                  </span>
                  {getEventTemporalStatusLabel(event) && (
                    <span className="rounded-full border border-border bg-background px-3 py-2 text-xs font-semibold text-text-secondary">
                      {getEventTemporalStatusLabel(event)}
                    </span>
                  )}
                  {getEventRegistrationStatusLabel(event) && (
                    <span
                      className="rounded-full border border-border bg-background px-3 py-2 text-xs font-semibold text-text-secondary"
                      title="El cupo disponible y las demás validaciones se revisan al intentar inscribirse."
                    >
                      {getEventRegistrationStatusLabel(event)}
                    </span>
                  )}
                  <span className="hidden border-l border-border-subtle pl-5 text-sm font-semibold text-brand-primary md:inline">
                    Gestionar estado
                  </span>
                  <ChevronRight className="text-text-muted" size={20} />
                </span>
              }
            />
          </Card>
        </div>
        <Card className="divide-y divide-border-subtle">
          <div className="px-6 py-5">
            <h3 className="text-xl font-bold text-text-primary">Acceso y acreditación</h3>
            <p className="mt-1 text-sm text-text-secondary">
              Configurá cómo se acredita y se controla el ingreso al evento.
            </p>
          </div>
          <Row
            icon={ScanLine}
            title="Scanner"
            description="Configurá la app de escaneo, dispositivos y modos de validación."
            onClick={() => {
              setScannerFacingMode(getScannerPreferences(eventId).facingMode);
              setScannerSettingsOpen(true);
            }}
          />
          <Row
            icon={ClipboardCheck}
            title="Control de acceso"
            description="Definí puntos de ingreso, reglas y acreditaciones válidas."
            onClick={() => navigate(`/event/${eventId}/operations`)}
          />
        </Card>
        <Card>
          <div className="px-6 py-5">
            <h3 className="text-xl font-bold text-text-primary">Equipo y permisos</h3>
            <p className="mt-1 text-sm text-text-secondary">
              Administrá el equipo de trabajo y sus niveles de acceso.
            </p>
          </div>
          <div className="border-t border-border-subtle">
            <Row
              icon={UsersRound}
              title="Gestionar staff"
              description="Invitá miembros, asigná roles y permisos."
              onClick={() => navigate(`/event/${eventId}/staff`)}
            />
          </div>
        </Card>
        <EmergencyControlsSection
          eventId={eventId}
          title="Acciones de emergencia"
          description="Pausá funciones del evento cuando sea necesario."
          collapsed
        />
      </div>
    </Card>
  );
}
