import EventSettingsTabContent from './EventSettingsTabContent.jsx';

import { Sidebar } from '../../layout/Sidebar';
import { SettingsHeader } from './SettingsHeader.jsx';
import { SettingsNav } from './SettingsNav.jsx';

import { Button } from '../../ui/Button';

import { Dialog } from '../../ui/Dialog';
import { Camera } from 'lucide-react';
export default function EventConfigurationView({
  eventId,
  tab,
  setTab,
  toast,
  event,
  setScannerFacingMode,
  setScannerSettingsOpen,
  navigate,
  loading,
  ticketTypes,
  setTicketTypes,
  settings,
  setSettings,
  pricing,
  cancelTicketChanges,
  saving,
  saveTicketTypes,
  updatePayment,
  save,
  integrationStatus,
  integrationsAllowed,
  retryIntegrations,
  scannerSettingsOpen,
  scannerFacingMode,
  saveScannerSettings,
}) {
  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
        <div className="w-full px-6 py-7 md:px-9">
          <SettingsHeader eventId={eventId} />
          <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)]">
            <SettingsNav activeTab={tab} onTabChange={setTab} />
            <EventSettingsTabContent
              tab={tab}
              toast={toast}
              event={event}
              setScannerFacingMode={setScannerFacingMode}
              eventId={eventId}
              setScannerSettingsOpen={setScannerSettingsOpen}
              navigate={navigate}
              loading={loading}
              ticketTypes={ticketTypes}
              setTicketTypes={setTicketTypes}
              settings={settings}
              setSettings={setSettings}
              pricing={pricing}
              cancelTicketChanges={cancelTicketChanges}
              saving={saving}
              saveTicketTypes={saveTicketTypes}
              updatePayment={updatePayment}
              save={save}
              integrationStatus={integrationStatus}
              integrationsAllowed={integrationsAllowed}
              retryIntegrations={retryIntegrations}
            />
          </div>
        </div>
      </main>
      <Dialog
        isOpen={scannerSettingsOpen}
        onClose={() => setScannerSettingsOpen(false)}
        title="Configuración del scanner"
        description="Ajustá la cámara preferida para escanear desde este dispositivo."
        size="small"
      >
        <div className="space-y-5">
          <div>
            <p className="text-sm font-semibold text-text-primary">Cámara preferida</p>
            <p className="mt-1 text-sm leading-5 text-text-secondary">
              La cámara trasera suele enfocar mejor los carnets y códigos QR. También podés cambiarla desde el
              scanner.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cámara preferida">
              {[
                ['environment', 'Trasera', 'Recomendada'],
                ['user', 'Frontal', 'Selfie'],
              ].map(([mode, label, hint]) => (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-label={`Cámara ${label.toLowerCase()}`}
                  aria-checked={scannerFacingMode === mode}
                  onClick={() => setScannerFacingMode(mode)}
                  className={`min-h-20 rounded-xl border p-3 text-left transition-colors ${
                    scannerFacingMode === mode
                      ? 'border-brand-primary bg-brand-primary/10'
                      : 'border-border bg-background hover:bg-surface-hover'
                  }`}
                >
                  <span className="flex items-center gap-2 font-semibold text-text-primary">
                    <Camera
                      size={17}
                      className={scannerFacingMode === mode ? 'text-brand-primary' : 'text-text-secondary'}
                    />
                    Cámara {label}
                  </span>
                  <span className="mt-1 block text-xs text-text-secondary">{hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-border-subtle bg-background/50 p-3 text-sm leading-5 text-text-secondary">
            El scanner también permite ingresar un código manualmente. La lectura se habilita para el staff
            autorizado del evento.
          </div>
          <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
            <Button variant="secondary" onClick={() => setScannerSettingsOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={saveScannerSettings}>Guardar preferencia</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
