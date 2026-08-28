import React, { useState, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { CreditCard, CheckCircle, Package, Receipt } from 'lucide-react';

import PageErrorBanner from '../../components/PageErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
import PlanCards from './PlanCards';

export default function OrgBillingPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const parentRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count: invoices.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 48, // Approximate row height
    overscan: 5,
  });

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
            const [subRes, plansRes, invRes] = await Promise.all([
        api.get('/api/organization/billing/subscription').catch(err => {
          console.error('Subscription error', err);
          return { data: { data: null } };
        }),
        api.get('/api/organization/billing/plans').catch(err => {
          console.error('Plans error', err);
          return { data: { data: [] } };
        }),
        api.get('/api/organization/billing/invoices').catch(err => {
          console.error('Invoices error', err);
          return { data: { data: [] } };
        })
      ]);

      setSubscription(subRes.data.data);
      setPlans(plansRes.data.data);
      setInvoices(invRes.data.data);
    } catch (err) {
      console.error(err);
      setError('Error cargando la información de facturación.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

    const handleChangePlan = async (planId) => {
    try {
      setActionLoading(true);
      const res = await api.post('/api/organization/billing/subscription/change-plan', { newPlanId: planId });
      
      const checkoutUrl = res.data?.data?.checkoutUrl;
      if (checkoutUrl) {
        toast.info('Redirigiendo a la pasarela de pago...', { duration: 3000 });
        setTimeout(() => setActionLoading(false), 1500); // Prevent bfcache stuck state
        window.location.href = checkoutUrl;
      } else {
        toast.success('Plan cambiado exitosamente');
        await loadData();
        setActionLoading(false);
      }
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error?.message || 'Error al cambiar de plan');
      setActionLoading(false);
    }
  };

  const handleCancelPlan = async () => {
    if (!window.confirm('¿Seguro que deseas cancelar tu suscripción? Se cobrará hasta fin de mes.')) return;
    try {
      setActionLoading(true);
      await api.post('/api/organization/billing/subscription/cancel');
      toast.success('Suscripción cancelada');
      await loadData();
      setActionLoading(false);
    } catch (err) {
      toast.error('No se pudo cancelar la suscripción');
      setActionLoading(false);
    }
  };

  const handleContactSales = () => window.open('https://wa.me/5491100000000?text=Hola,%20me%20interesa%20el%20plan%20Enterprise%20de%20IDENTIFIKTE.', '_blank');

  if (loading) return <div className="p-8 text-center text-text-muted">Cargando datos de facturación...</div>;

  return (
    <div className="space-y-6">
      <PageErrorBanner message={error} onRetry={loadData} />
      
      {/* Current Plan */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <Package className="text-brand-primary" size={20} /> Plan Actual
        </h3>

        {subscription ? (
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-surface p-5 border border-border rounded-xl">
            <div>
              <p className="text-sm font-bold text-text-secondary uppercase mb-1">Tu Suscripción</p>
              <h3 className="text-2xl font-black">{subscription.plan_name || 'Suscripción Activa'}</h3>
              <p className="text-sm mt-1">
                Estado: <span className={`font-bold uppercase ${subscription.status === 'active' ? 'text-success' : 'text-warning'}`}>{subscription.status}</span>
              </p>
              {subscription.status === 'active' && (
                <p className="text-xs text-text-muted mt-2">Próximo ciclo: {new Date(subscription.current_period_end).toLocaleDateString()}</p>
              )}
            </div>
            
            <div className="flex flex-col gap-2 md:items-end shrink-0">
              <button 
                onClick={handleCancelPlan} 
                disabled={subscription.status === 'cancelled' || actionLoading}
                className="text-xs font-semibold text-danger hover:text-semantic-error/80 transition-colors px-3 py-2 border border-semantic-error/20 rounded-lg bg-semantic-error/5 hover:bg-semantic-error/10 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {subscription.status === 'cancelled' ? 'Plan Cancelado' : 'Cancelar Suscripción'}
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-surface p-6 border border-border rounded-xl text-center">
            <h3 className="text-lg font-bold mb-2">No tienes una suscripción activa</h3>
            <p className="text-sm text-text-secondary">Selecciona un plan a continuación para potenciar tu organización.</p>
          </div>
        )}
      </div>

      {/* Available Plans */}
      <div className="space-y-4" data-tour="step-2">
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <CreditCard className="text-brand-primary" size={20} /> Planes y Upgrades
        </h3>
        <PlanCards plans={plans} subscription={subscription} actionLoading={actionLoading} onChangePlan={handleChangePlan} onContactSales={handleContactSales} />
      </div>

      {false && (
      <div className="space-y-4" data-tour="step-2">
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <CreditCard className="text-brand-primary" size={20} /> Planes y Upgrades
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6 items-stretch">
          {plans.filter(p => p.plan_code !== 'enterprise' && p.is_legacy !== true).map(plan => (
            <div key={plan.id} className={`p-6 border rounded-xl flex flex-col h-full transition-colors duration-150 ${subscription?.plan_id === plan.id ? 'border-brand-green bg-brand-green/5' : 'border-border bg-surface hover:border-brand-green/50'}`}>
              {subscription?.plan_id === plan.id && (
                <span className="self-start px-2 py-1 bg-brand-primary text-on-brand text-[10px] font-bold uppercase tracking-wider rounded mb-3">Plan Actual</span>
              )}
              <h3 className="text-xl font-bold text-text-primary">{plan.name} {plan.plan_code === 'pro' && <span className="ml-2 text-xs bg-brand-primary/10 text-brand-primary px-2 py-1 rounded uppercase tracking-wide">Recomendado</span>}</h3>
              
              <div className="my-4">
                {plan.plan_code === 'standard' ? (
                  <>
                    <p className="text-3xl font-bold text-text-primary">${plan.monthly_price ?? 0}<span className="text-sm font-medium text-text-muted">/siempre</span></p>
                    <p className="text-xs text-text-muted mt-1">Empezá sin costos fijos. Pagás cuando vendés.</p>
                  </>
                ) : (
                  <>
                    {plan.monthly_price != null ? (
                      <p className="text-3xl font-bold text-text-primary">${plan.monthly_price}<span className="text-sm font-medium text-text-muted">/mes</span></p>
                    ) : (
                      <p className="text-2xl font-bold text-text-primary">Consultar precio</p>
                    )}
                    {plan.event_price != null && (
                      <p className="text-xs text-text-secondary mt-1">O pagá ${plan.event_price} por un único evento</p>
                    )}
                  </>
                )}
              </div>
              
              <ul className="text-sm space-y-3 mb-8 flex-1">
                {plan.limits?.marketplace_fee_percent != null && (
                  <li className="flex gap-2 items-start">
                    <CheckCircle size={16} className="text-brand-primary mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-brand-primary">{plan.limits.marketplace_fee_percent}%</strong> de comisión de plataforma <br/>
                      <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider">(Puede trasladarse al comprador)</span>
                    </span>
                  </li>
                )}
                {plan.plan_code === 'pro' && (
                  <li className="flex gap-2 items-start">
                    <CheckCircle size={16} className="text-success mt-0.5 shrink-0" />
                    <span>Permite crear eventos gratuitos o al 100% de descuento.</span>
                  </li>
                )}
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-success shrink-0" /> {plan.limits?.max_attendees_per_event < 0 ? 'Capacidad personalizada por evento' : `Hasta ${plan.limits?.max_attendees_per_event ?? plan.limits?.attendees} asistentes por evento`}</li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-success shrink-0" /> {plan.limits?.events < 0 ? (plan.plan_code === 'standard' ? 'Eventos pagos ilimitados' : plan.plan_code === 'pro' ? 'Eventos ilimitados' : 'Eventos personalizados') : `Hasta ${plan.limits?.events} eventos activos`}</li>
                <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-success shrink-0" /> {plan.limits?.staff < 0 ? 'Staff personalizado' : `Hasta ${plan.limits?.staff} usuarios de staff`}</li>
                {plan.plan_code === 'pro' && plan.limits?.allows_advanced_forms && <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-success shrink-0" /> Formularios avanzados, archivos, mapa/GPS y herramientas operativas</li>}
                {plan.plan_code === 'pro' && plan.limits?.allows_advanced_analytics && <li className="flex gap-2 items-center"><CheckCircle size={14} className="text-success shrink-0" /> Analíticas y exportaciones avanzadas</li>}
                {plan.plan_code === 'standard' && <li className="flex gap-2 items-center text-text-secondary"><CheckCircle size={14} className="text-success shrink-0" /> Formularios, cupones, QR + scanner y métricas completas del evento</li>}
                {plan.plan_code === 'standard' && <li className="flex gap-2 items-center text-text-secondary"><span className="text-[10px] font-bold uppercase tracking-wide border border-brand-primary/30 text-brand-primary rounded px-1.5 py-0.5 shrink-0">Pro</span> Mapa/GPS, checkpoints, archivos y analytics avanzados</li>}
              </ul>

              <div className="mt-auto pt-6 flex flex-col gap-2">
                {subscription?.plan_id !== plan.id && plan.plan_code !== 'standard' && (
                  <Button variant="primary" className="w-full" onClick={() => handleChangePlan(plan.id)} disabled={actionLoading}>
                    {actionLoading ? 'Procesando...' : 'Suscribirse (Mensual)'}
                  </Button>
                )}
                {plan.plan_code === 'pro' && plan.event_price != null && (
                  <Button variant="outline" className="w-full" onClick={() => alert('Pronto podrás comprar Pro para un evento individual.')} disabled={actionLoading}>
                    Comprar Pro para 1 evento
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>

        {plans.find(p => p.plan_code === 'enterprise') && (
          <div className={`p-6 border rounded-xl flex flex-col md:flex-row items-center justify-between gap-6 transition-colors duration-150 ${subscription?.plan_id === plans.find(p => p.plan_code === 'enterprise').id ? 'border-brand-green bg-brand-green/5' : 'border-brand-green/30 bg-gradient-to-r from-surface-overlay to-brand-green/5 hover:border-brand-green/50'}`}>
            <div className="flex-1">
              {subscription?.plan_id === plans.find(p => p.plan_code === 'enterprise').id && (
                <span className="inline-block px-2 py-1 bg-brand-primary text-on-brand text-[10px] font-bold uppercase tracking-wider rounded mb-2">Plan Actual</span>
              )}
              <h3 className="text-xl font-bold text-text-primary mb-1">Enterprise</h3>
              <p className="text-sm text-text-secondary mb-3">Solución a medida para productoras y grandes festivales que requieren máxima personalización.</p>
              
              <ul className="text-xs flex flex-wrap gap-x-4 gap-y-2">
                <li className="flex gap-1.5 items-center"><CheckCircle size={14} className="text-brand-primary shrink-0" /> <strong className="text-brand-primary">Comisiones negociables</strong></li>
                <li className="flex gap-1.5 items-center"><CheckCircle size={14} className="text-success shrink-0" /> Capacidad y eventos personalizados</li>
                <li className="flex gap-1.5 items-center"><CheckCircle size={14} className="text-success shrink-0" /> Staff y límites personalizados</li>
                <li className="flex gap-1.5 items-center"><CheckCircle size={14} className="text-success shrink-0" /> Configuración comercial y soporte a medida</li>
                <li className="flex gap-1.5 items-center"><CheckCircle size={14} className="text-success shrink-0" /> SLA futuro disponible por acuerdo</li>
              </ul>
            </div>
            
            <div className="shrink-0 w-full md:w-auto text-center md:text-right flex flex-col items-center md:items-end">
               {subscription?.plan_id !== plans.find(p => p.name === 'Enterprise').id ? (
                 <>
                   <p className="text-2xl font-bold text-text-primary mb-1">A Medida</p>
                   <Button variant="primary" className="w-full md:w-auto mt-2" onClick={() => window.open('https://wa.me/5491100000000?text=Hola,%20me%20interesa%20el%20plan%20Enterprise%20de%20IDENTIFIKTE.', '_blank')}>
                     Hablar con ventas
                   </Button>
                 </>
               ) : (
                 <p className="text-2xl font-bold text-brand-primary mb-1">Plan Activo</p>
               )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Billing History */}
      <div className="space-y-4">
        <h3 className="text-lg font-bold text-text-primary flex items-center gap-2">
          <Receipt className="text-brand-primary" size={20} /> Historial de Facturación
        </h3>

        {invoices.length === 0 ? (
          <p className="text-sm text-text-muted">No hay facturas aún.</p>
        ) : (
          <div 
            ref={parentRef}
            className="overflow-auto max-h-[400px]"
          >
            <table className="w-full text-left text-sm">
              <thead className="bg-background text-xs uppercase text-text-muted border-b border-border sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Monto</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Referencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-default">
                {rowVirtualizer.getVirtualItems().length > 0 && (
                  <tr style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }} />
                )}
                {rowVirtualizer.getVirtualItems().map(virtualRow => {
                  const inv = invoices[virtualRow.index];
                  return (
                    <tr 
                      key={inv.id} 
                      ref={rowVirtualizer.measureElement}
                      data-index={virtualRow.index}
                      className="hover:bg-surface-overlay transition-colors duration-150"
                    >
                      <td className="px-4 py-3">{new Date(inv.created_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3 font-bold">${inv.amount}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${inv.status === 'paid' ? 'bg-semantic-success/20 text-success' : 'bg-semantic-warning/20 text-warning'}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{inv.id.substring(0,8)}</td>
                    </tr>
                  );
                })}
                {rowVirtualizer.getVirtualItems().length > 0 && (
                  <tr style={{ height: `${rowVirtualizer.getTotalSize() - rowVirtualizer.getVirtualItems()[rowVirtualizer.getVirtualItems().length - 1].end}px` }} />
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
