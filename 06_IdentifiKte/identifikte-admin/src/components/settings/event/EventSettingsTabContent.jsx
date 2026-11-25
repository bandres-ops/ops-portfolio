import EventGeneralSettings from './EventGeneralSettings.jsx';
import { Card } from './Card.jsx';
import { PageLoader } from '../../ui/PageLoader';
import EventTicketTypesEditor from '../../events/EventTicketTypesEditor';
import { getEstimateMethod } from '../../../utils/eventPricingEstimate';
import { Button } from '../../ui/Button';
import EventPaymentMethods from './EventPaymentMethods.jsx';
import { CircleDollarSign } from 'lucide-react';
import EventEmailPreview from './EventEmailPreview.jsx';
import { Integrations } from './Integrations.jsx';
export default function EventSettingsTabContent({
  tab,
  toast,
  event,
  setScannerFacingMode,
  eventId,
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
}) {
  return (
    <div className="min-w-0">
      {tab === 'general' && (
        <EventGeneralSettings
          toast={toast}
          event={event}
          setScannerFacingMode={setScannerFacingMode}
          eventId={eventId}
          setScannerSettingsOpen={setScannerSettingsOpen}
          navigate={navigate}
        />
      )}
      {tab === 'tickets' && (
        <div className="space-y-5">
          <Card className="p-5 md:p-7">
            {loading ? (
              <PageLoader text="Cargando entradas…" />
            ) : (
              <>
                <EventTicketTypesEditor
                  tickets={ticketTypes}
                  onChange={setTicketTypes}
                  eventCapacity={settings.capacity || ''}
                  onEventCapacityChange={(value) =>
                    setSettings((current) => ({ ...current, capacity: value }))
                  }
                  feePercent={pricing.feePercent}
                  tariffCatalog={pricing.tariffCatalog}
                  pricingLoading={pricing.loading}
                  pricingError={pricing.error}
                  onRetryPricing={pricing.retry}
                  planCode={pricing.planCode}
                  collectionMethod={getEstimateMethod(settings)}
                  onCollectionMethodChange={(method) =>
                    setSettings((current) => ({ ...current, pricing_estimate_method: method }))
                  }
                  currency={event?.organization?.currency || 'ARS'}
                />
                <div className="mt-5 flex justify-end border-t border-border-subtle pt-4">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={cancelTicketChanges}
                    disabled={saving}
                    className="mr-3"
                  >
                    Cancelar cambios
                  </Button>
                  <Button type="button" onClick={saveTicketTypes} disabled={saving} isLoading={saving}>
                    Guardar entradas y precios
                  </Button>
                </div>
              </>
            )}
          </Card>
        </div>
      )}
      {tab === 'billing' && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <EventPaymentMethods settings={settings} updatePayment={updatePayment} />
          <aside>
            <Card>
              <div className="p-6">
                <h2 className="text-xl font-bold text-text-primary">Estado de cobro</h2>
                <div className="mt-6 space-y-5">
                  <div className="flex items-center gap-3">
                    <CircleDollarSign className="text-[#7DB5FF]" />
                    <div>
                      <p className="font-semibold text-text-primary">Mercado Pago</p>
                      <p
                        className={`mt-1 text-sm ${
                          settings.payment_methods.mercado_pago.enabled ? 'text-success' : 'text-danger'
                        }`}
                      >
                        {settings.payment_methods.mercado_pago.enabled ? 'Activo' : 'No conectado'}
                      </p>
                    </div>
                  </div>
                  <div className="border-t border-border-subtle pt-5">
                    <p className="font-semibold text-text-primary">Cobro manual</p>
                    <p
                      className={`mt-1 text-sm ${
                        settings.payment_methods.manual.enabled ? 'text-success' : 'text-text-muted'
                      }`}
                    >
                      {settings.payment_methods.manual.enabled ? 'Activo' : 'Desactivado'}
                    </p>
                  </div>
                </div>
                <p className="mt-6 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm leading-5 text-warning">
                  Sólo Owner y Superadmin pueden modificar cobros.
                </p>
              </div>
            </Card>
          </aside>
          <div className="xl:col-span-2 flex justify-end">
            <Button isLoading={saving} onClick={() => save({ payment_methods: settings.payment_methods })}>
              Guardar cambios
            </Button>
          </div>
        </div>
      )}
      {tab === 'communication' && (
        <EventEmailPreview
          settings={settings}
          setSettings={setSettings}
          event={event}
          saving={saving}
          save={save}
        />
      )}
      {tab === 'integrations' && (
        <Integrations
          status={integrationStatus}
          allowed={integrationsAllowed}
          retry={retryIntegrations}
          toast={toast}
        />
      )}
    </div>
  );
}
