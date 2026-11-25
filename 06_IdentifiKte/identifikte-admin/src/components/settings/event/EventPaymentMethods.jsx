import { Card } from './Card.jsx';
import { CircleDollarSign } from 'lucide-react';
import { Toggle } from './Toggle.jsx';
import { ShieldCheck } from 'lucide-react';
import { CreditCard } from 'lucide-react';
import { Input } from '../../ui/Input';
export default function EventPaymentMethods({ settings, updatePayment }) {
  return (
    <Card>
      <div className="px-6 py-6">
        <h2 className="text-2xl font-bold text-text-primary">Cobros</h2>
        <p className="mt-1 text-sm text-text-secondary">
          Definí cómo reciben y validan pagos tus asistentes.
        </p>
      </div>
      <div className="mx-6 rounded-xl border border-border-subtle bg-background/40 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1475DE]/20 text-[#7DB5FF]">
              <CircleDollarSign size={29} />
            </span>
            <div>
              <h3 className="text-lg font-bold text-text-primary">Mercado Pago</h3>
              <p className="mt-1 max-w-lg text-sm leading-6 text-text-secondary">
                Permite que tus asistentes paguen sus entradas de forma online a través de Mercado Pago.
              </p>
            </div>
          </div>
          <Toggle
            label="Mercado Pago"
            checked={settings.payment_methods.mercado_pago.enabled}
            onChange={(enabled) => updatePayment('mercado_pago', { enabled })}
          />
        </div>
        {settings.payment_methods.mercado_pago.enabled && (
          <div className="mt-5 border-t border-border-subtle pt-5 text-sm text-text-secondary">
            La cuenta se conecta de forma segura con Mercado Pago desde{' '}
            <a href="/settings/billing" className="font-semibold text-brand-primary hover:underline">
              Configuración → Cobros
            </a>
            .
          </div>
        )}
        <p className="mt-5 flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-elevated px-4 py-3 text-sm text-text-secondary">
          <ShieldCheck size={18} />
          Conectá tu cuenta de Mercado Pago para recibir pagos online de manera segura.
        </p>
      </div>
      <div className="mx-6 my-6 rounded-xl border border-border-subtle bg-background/40 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-elevated text-text-secondary">
              <CreditCard size={27} />
            </span>
            <div>
              <h3 className="text-lg font-bold text-text-primary">Cobro manual (híbrido)</h3>
              <p className="mt-1 text-sm leading-6 text-text-secondary">
                Permite pagos por transferencia u otros medios que luego validás de forma manual.
              </p>
            </div>
          </div>
          <Toggle
            label="Cobro manual"
            checked={settings.payment_methods.manual.enabled}
            onChange={(enabled) => updatePayment('manual', { enabled })}
          />
        </div>
        {settings.payment_methods.manual.enabled && (
          <div className="mt-6 grid gap-5 border-t border-border-subtle pt-5">
            <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[160px_minmax(0,1fr)] md:items-center">
              Alias bancario
              <Input
                value={settings.payment_methods.manual.alias}
                onChange={(e) =>
                  updatePayment('manual', {
                    alias: e.target.value,
                  })
                }
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[160px_minmax(0,1fr)] md:items-center">
              CBU / CVU
              <Input
                value={settings.payment_methods.manual.cbu}
                onChange={(e) => updatePayment('manual', { cbu: e.target.value })}
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[160px_minmax(0,1fr)] md:items-center">
              Titular de la cuenta
              <Input
                value={settings.payment_methods.manual.owner}
                onChange={(e) =>
                  updatePayment('manual', {
                    owner: e.target.value,
                  })
                }
              />
            </label>
            <label className="grid gap-2 text-sm font-semibold text-text-primary md:grid-cols-[160px_minmax(0,1fr)]">
              Instrucciones
              <textarea
                value={settings.payment_methods.manual.instructions}
                onChange={(e) =>
                  updatePayment('manual', {
                    instructions: e.target.value,
                  })
                }
                className="min-h-24 rounded-lg border border-border bg-input-background px-4 py-3 text-sm font-normal text-text-primary outline-none focus:border-brand-primary"
              />
            </label>
          </div>
        )}
      </div>
    </Card>
  );
}
