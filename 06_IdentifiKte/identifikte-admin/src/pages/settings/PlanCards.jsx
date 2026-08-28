import React from 'react';
import { CheckCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';

const planOrder = { standard: 0, pro: 1, enterprise: 2 };

const formatLimit = (value, fallback = 'Personalizado') => {
  if (value === undefined || value === null || value === '' || Number(value) < 0) return fallback;
  return Number(value).toLocaleString('es-AR');
};

const eventLimit = (code, limits) => {
  if (code === 'standard') return 'Eventos pagos';
  if (code === 'enterprise') return 'Eventos y capacidad personalizados';
  return Number(limits.events) < 0 ? 'Eventos ilimitados' : `Hasta ${formatLimit(limits.events)} eventos activos`;
};

function planCopy(plan) {
  const code = String(plan.plan_code || '').toLowerCase();
  const limits = plan.limits || {};
  const fee = limits.marketplace_fee_percent;

  if (code === 'enterprise') {
    return {
      description: 'Para operaciones que requieren personalización, integraciones y capacidades avanzadas.',
      price: 'A medida',
      priceNote: 'Configuración comercial personalizada',
      fee: 'Comisión negociable',
      limits: ['Límites personalizados', 'Capacidad acordada según la operación'],
      intro: 'Incluye Pro, más:',
      features: ['Vehicle Tracking', 'Automatizaciones avanzadas y de organización', 'White Label y dominio personalizado', 'Remitente de correo verificado', 'API Keys, Webhooks e integraciones', 'Límites y soporte a medida'],
    };
  }

  if (code === 'pro') {
    return {
      description: 'Más capacidad y herramientas avanzadas para operar eventos con mayor control.',
      price: plan.monthly_price != null ? `$${plan.monthly_price}` : 'Consultar precio',
      priceNote: plan.monthly_price != null ? 'por mes' : 'Precio según configuración comercial',
      fee: fee != null ? `${fee}% por entrada` : 'Comisión según configuración comercial',
      limits: [`Hasta ${formatLimit(limits.max_attendees_per_event, '10.000')} asistentes por evento`, eventLimit(code, limits), `Hasta ${formatLimit(limits.staff, 'Personalizado')} usuarios de staff`],
      intro: 'Incluye Standard, más:',
      features: ['Eventos gratuitos', 'Formularios avanzados y archivos', 'Live Map, GPS y checkpoints', 'Operación en vivo', 'Automatizaciones configurables', 'Analítica y exportaciones avanzadas'],
    };
  }

  return {
    description: 'Las herramientas esenciales para crear eventos, vender entradas y gestionar asistentes.',
    price: '$0',
    priceNote: 'Sin mensualidad · pagás cuando vendés',
    fee: fee != null ? `${fee}% por entrada` : 'Comisión según configuración comercial',
    limits: [`Hasta ${formatLimit(limits.max_attendees_per_event, '1.000')} asistentes por evento`, eventLimit(code, limits), `Hasta ${formatLimit(limits.staff, 'Personalizado')} usuarios de staff`],
    intro: 'Incluye:',
    features: ['Eventos pagos', 'Formularios básicos', 'Registro y ticketing', 'QR y check-in', 'Staff básico', 'Reportes esenciales'],
  };
}

export default function PlanCards({ plans, subscription, actionLoading, onChangePlan, onContactSales }) {
  const visiblePlans = [...plans]
    .filter((plan) => ['standard', 'pro', 'enterprise'].includes(String(plan.plan_code || '').toLowerCase()))
    .sort((a, b) => (planOrder[a.plan_code] ?? 99) - (planOrder[b.plan_code] ?? 99));

  return (
    <div className="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3">
      {visiblePlans.map((plan) => {
        const code = String(plan.plan_code || '').toLowerCase();
        const current = subscription?.plan_id === plan.id;
        const copy = planCopy(plan);

        return (
          <article key={plan.id} className={`flex h-full min-w-0 flex-col rounded-xl border p-5 transition-colors ${current ? 'border-brand-green bg-brand-green/5' : code === 'enterprise' ? 'border-brand-green/30 bg-surface' : 'border-border bg-surface hover:border-brand-green/50'}`}>
            <div className="min-h-[78px]">
              <div className="mb-2 flex min-h-5 items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-text-muted">{code === 'enterprise' ? 'Plan comercial' : 'Plan'}</span>
                {current && <span className="rounded bg-brand-primary px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-on-brand">Plan actual</span>}
              </div>
              <h3 className="text-xl font-bold text-text-primary">{plan.name || (code === 'standard' ? 'Standard' : code === 'pro' ? 'Pro' : 'Enterprise')}</h3>
              <p className="mt-1 text-xs leading-5 text-text-secondary">{copy.description}</p>
            </div>

            <div className="mt-5 border-y border-border-subtle py-4">
              <p className="text-2xl font-bold text-text-primary">{copy.price}</p>
              <p className="mt-1 text-xs text-text-muted">{copy.priceNote}</p>
              <p className="mt-3 text-sm font-bold text-brand-primary">{copy.fee}</p>
              {code !== 'enterprise' && <p className="mt-1 text-[11px] text-text-muted">Se puede trasladar al comprador.</p>}
            </div>

            <div className="mt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-muted">Límites principales</p>
              <ul className="space-y-2 text-sm text-text-secondary">
                {copy.limits.map((item) => <li key={item} className="flex items-start gap-2"><CheckCircle size={14} className="mt-0.5 shrink-0 text-success" />{item}</li>)}
              </ul>
            </div>

            <div className="mt-5 flex-1">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-muted">{copy.intro}</p>
              <ul className="space-y-2 text-sm text-text-secondary">
                {copy.features.map((item) => <li key={item} className="flex items-start gap-2"><CheckCircle size={14} className="mt-0.5 shrink-0 text-success" />{item}</li>)}
              </ul>
            </div>

            <div className="mt-6 border-t border-border-subtle pt-4">
              {code === 'enterprise' ? (
                current ? <p className="text-center text-sm font-bold text-brand-primary">Plan activo</p> : <Button variant="primary" className="w-full" onClick={onContactSales}>Hablar con ventas</Button>
              ) : code === 'pro' && !current ? (
                <Button variant="primary" className="w-full" onClick={() => onChangePlan(plan.id)} disabled={actionLoading}>{actionLoading ? 'Procesando...' : 'Suscribirse'}</Button>
              ) : current ? <p className="text-center text-sm font-bold text-brand-primary">Plan actual</p> : <p className="text-center text-xs text-text-muted">Plan base</p>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
