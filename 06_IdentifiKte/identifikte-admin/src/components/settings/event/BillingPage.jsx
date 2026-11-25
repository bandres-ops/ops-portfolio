import { Sidebar } from '../../layout/Sidebar';
import { SettingsHeader } from './SettingsHeader.jsx';
import { SettingsNav } from './SettingsNav.jsx';
import { Card } from './Card.jsx';
import { CircleDollarSign } from 'lucide-react';
import { Toggle } from './Toggle.jsx';
import { ShieldCheck } from 'lucide-react';
import { CreditCard } from 'lucide-react';
import { BillingInput } from './BillingInput.jsx';
import { getEventPaymentMethodLabel } from '../../../utils/eventPaymentSettings';
import { Button } from '../../ui/Button';
export function BillingPage({ eventId, settings, updatePayment, saving, onSave, onTabChange }) {
  const payment = settings.payment_methods;
  return (
    <div className="flex h-screen overflow-hidden bg-background page-transition-enter">
      <Sidebar eventId={eventId} />
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="min-w-0 flex-1 overflow-y-auto custom-scrollbar">
          <div className="w-full px-6 py-7 md:px-9">
            <SettingsHeader eventId={eventId} />
            <div className="mt-6 grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)_330px]">
              <SettingsNav activeTab="billing" onTabChange={onTabChange} />
              <Card>
                <div className="p-6">
                  <h2 className="text-3xl font-bold text-text-primary">Cobros</h2>
                  <p className="mt-1 text-base text-text-secondary">
                    Definí cómo reciben y validan pagos tus asistentes.
                  </p>
                </div>
                <div className="mx-5 rounded-xl border border-border-subtle bg-background/30 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-6">
                    <div className="flex gap-4">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#1475DE]/20 text-[#7DB5FF]">
                        <CircleDollarSign size={29} />
                      </span>
                      <div>
                        <h3 className="text-xl font-bold text-text-primary">Mercado Pago</h3>
                        <p className="mt-1 max-w-lg text-sm leading-6 text-text-secondary">
                          Permite que tus asistentes paguen sus entradas de forma online a través de Mercado
                          Pago.
                        </p>
                      </div>
                    </div>
                    <Toggle
                      label="Mercado Pago"
                      checked={payment.mercado_pago.enabled}
                      onChange={(enabled) => updatePayment('mercado_pago', { enabled })}
                    />
                  </div>
                  {payment.mercado_pago.enabled && (
                    <div className="mt-5 border-t border-border-subtle pt-5 text-sm text-text-secondary">
                      Conectá la cuenta de forma segura desde{' '}
                      <a
                        href="/settings/billing"
                        className="font-semibold text-brand-primary hover:underline"
                      >
                        Configuración → Cobros
                      </a>
                      .
                    </div>
                  )}
                  <p className="mt-5 flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-elevated/70 px-4 py-3 text-sm text-text-secondary">
                    <ShieldCheck size={18} />
                    Conectá tu cuenta de Mercado Pago para recibir pagos online de manera segura.
                  </p>
                </div>
                <div className="m-5 rounded-xl border border-border-subtle bg-background/30 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-6">
                    <div className="flex gap-4">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-surface-elevated text-text-secondary">
                        <CreditCard size={27} />
                      </span>
                      <div>
                        <h3 className="text-xl font-bold text-text-primary">Cobro manual (híbrido)</h3>
                        <p className="mt-1 max-w-xl text-sm leading-6 text-text-secondary">
                          Permite que tus asistentes realicen pagos por transferencia u otros medios, que
                          luego validás de forma manual.
                        </p>
                      </div>
                    </div>
                    <Toggle
                      label="Cobro manual"
                      checked={payment.manual.enabled}
                      onChange={(enabled) => updatePayment('manual', { enabled })}
                    />
                  </div>
                  {payment.manual.enabled && (
                    <div className="mt-6 space-y-5 border-t border-border-subtle pt-5">
                      <BillingInput
                        label="Alias bancario"
                        help="Alias para transferencias (ej. mi-evento.mp)"
                        value={payment.manual.alias}
                        onChange={(e) => updatePayment('manual', { alias: e.target.value })}
                      />
                      <BillingInput
                        label="CBU / CVU"
                        help="CBU o CVU de la cuenta donde recibirás los pagos."
                        value={payment.manual.cbu}
                        onChange={(e) => updatePayment('manual', { cbu: e.target.value })}
                      />
                      <BillingInput
                        label="Titular de la cuenta"
                        help="Nombre y apellido o razón social del titular."
                        value={payment.manual.owner}
                        onChange={(e) => updatePayment('manual', { owner: e.target.value })}
                      />
                      <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[165px_minmax(0,1fr)]">
                        <span>Instrucciones especiales</span>
                        <span>
                          <textarea
                            value={payment.manual.instructions}
                            onChange={(e) =>
                              updatePayment('manual', {
                                instructions: e.target.value,
                              })
                            }
                            className="min-h-24 w-full rounded-lg border border-border bg-input-background px-4 py-3 text-sm font-normal text-text-primary outline-none focus:border-brand-primary"
                          />
                          <small className="mt-1 block text-xs font-normal text-text-muted">
                            Información adicional que verán tus asistentes al momento de pagar.
                          </small>
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              </Card>
              <aside>
                <Card className="p-6">
                  <h2 className="text-2xl font-bold text-text-primary">Métodos habilitados</h2>
                  <div className="mt-6 space-y-6">
                    <div className="flex items-center gap-4 rounded-xl bg-surface-hover/45 p-4">
                      <CircleDollarSign className="text-[#7DB5FF]" size={28} />
                      <div>
                        <p className="font-semibold text-text-primary">Mercado Pago</p>
                        <p
                          className={`mt-1 text-sm ${
                            payment.mercado_pago.enabled ? 'text-success' : 'text-danger'
                          }`}
                        >
                          ●{' '}
                          {payment.mercado_pago.enabled
                            ? getEventPaymentMethodLabel(true)
                            : getEventPaymentMethodLabel(false)}
                        </p>
                        <a
                          href="/settings/billing"
                          className="mt-2 inline-flex min-h-9 items-center text-sm font-semibold text-brand-primary hover:underline"
                        >
                          Revisar conexión de la organización →
                        </a>
                        <p className="mt-1 max-w-xs text-xs leading-5 text-text-muted">
                          Este ajuste solo habilita Mercado Pago para este evento. La cuenta se conecta por
                          separado desde la configuración de la organización.
                        </p>
                      </div>
                    </div>
                    <div className="border-t border-border-subtle pt-5">
                      <div className="flex items-center gap-3">
                        <CreditCard className="text-text-secondary" />
                        <div>
                          <p className="font-semibold text-text-primary">Cobro manual</p>
                          <p
                            className={`mt-1 text-sm ${
                              payment.manual.enabled ? 'text-success' : 'text-text-muted'
                            }`}
                          >
                            ●{' '}
                            {payment.manual.enabled
                              ? 'Habilitado en este evento'
                              : 'Deshabilitado en este evento'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                  <p className="mt-6 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm leading-5 text-warning">
                    Sólo Owner y Superadmin pueden modificar cobros.
                  </p>
                </Card>
              </aside>
            </div>
          </div>
        </div>
        <footer className="flex shrink-0 items-center justify-end border-t border-border-subtle bg-background px-6 py-5 md:px-9">
          <Button isLoading={saving} onClick={() => onSave({ payment_methods: payment })}>
            Guardar cambios
          </Button>
        </footer>
      </main>
    </div>
  );
}
