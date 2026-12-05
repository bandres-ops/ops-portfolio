import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarDays, CreditCard, FileText, Link2, Users } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import api from '../../services/api';
import PageErrorBanner from '../../components/PageErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';
import PlanCards from './PlanCards';
import OrgMercadoPagoSection from './OrgMercadoPagoSection';
import OrganizationCommissionAccount from '../../components/commissions/OrganizationCommissionAccount';
import { getSubscriptionPeriodDisplay, getSubscriptionStatusLabel } from '../../utils/subscriptionPeriod';

const dateFormatter = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' });
const planLabel = (subscription) => subscription?.plan_name || 'Sin plan';
const planLimits = (subscription) => subscription?.plan_limits || {};

function limitText(value, singular, plural = singular) {
  if (value === undefined || value === null || Number(value) < 0) return 'Ilimitados';
  return `${Number(value).toLocaleString('es-AR')} ${Number(value) === 1 ? singular : plural}`;
}

function UsageRow({ icon: Icon, label, value, progress = 0 }) {
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:grid sm:grid-cols-[250px_minmax(80px,1fr)_auto] sm:items-center sm:gap-5">
      <div className="flex items-center gap-3 text-sm font-medium text-text-primary"><Icon size={18} className="text-text-secondary" />{label}</div>
      <div className="h-1.5 overflow-hidden rounded-full bg-input-background"><div className="h-full min-w-1 rounded-full bg-brand-primary" style={{ width: `${Math.max(1, Math.min(progress, 100))}%` }} /></div>
      <span className="text-sm text-text-secondary sm:text-right">{value}</span>
    </div>
  );
}

export default function OrgBillingPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [searchParams, setSearchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [plansOpen, setPlansOpen] = useState(false);
  const [invoicesOpen, setInvoicesOpen] = useState(false);
  const [mercadoPagoOpen, setMercadoPagoOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get('plans') === 'true') {
      setPlansOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [subRes, plansRes, invoicesRes] = await Promise.all([
        api.get('/api/organization/billing/subscription').catch(() => ({ data: { data: null } })),
        api.get('/api/organization/billing/plans').catch(() => ({ data: { data: [] } })),
        api.get('/api/organization/billing/invoices').catch(() => ({ data: { data: [] } })),
      ]);
      setSubscription(subRes.data.data);
      setPlans(plansRes.data.data);
      setInvoices(invoicesRes.data.data);
    } catch (err) {
      console.error(err);
      setError('No se pudo cargar la información de facturación.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadData(); }, []);

  const handleChangePlan = async (planId) => {
    try {
      setActionLoading(true);
      const res = await api.post('/api/organization/billing/subscription/change-plan', { newPlanId: planId });
      const checkoutUrl = res.data?.data?.checkoutUrl;
      if (checkoutUrl) {
        toast.info('Redirigiendo a la pasarela de pago…');
        window.location.assign(checkoutUrl);
        return;
      }
      toast.success('Plan actualizado');
      setPlansOpen(false);
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error?.message || 'No se pudo cambiar el plan');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelPlan = async () => {
    if (!(await confirm({
      title: 'Cancelar suscripción',
      description: '¿Querés cancelar la suscripción al terminar el ciclo actual?',
      confirmLabel: 'Cancelar suscripción',
      cancelLabel: 'Volver',
      confirmVariant: 'destructive',
    }))) return;
    try {
      setActionLoading(true);
      await api.post('/api/organization/billing/subscription/cancel');
      toast.success('La suscripción se cancelará al finalizar el ciclo');
      await loadData();
    } catch (err) {
      console.error(err);
      toast.error('No se pudo cancelar la suscripción');
    } finally {
      setActionLoading(false);
    }
  };

  const handleContactSales = () => window.open('https://wa.me/5491100000000?text=Hola,%20me%20interesa%20el%20plan%20Enterprise%20de%20IDENTIFIKTE.', '_blank', 'noopener,noreferrer');
  const limits = planLimits(subscription);
  const periodEnd = getSubscriptionPeriodDisplay(subscription);
  const planCardLast4 = subscription?.payment_method_last4;
  const planNeedsPayment = !subscription || periodEnd.hasPassed || subscription?.status !== 'active';
  const paymentMethod = planCardLast4
    ? `Tarjeta terminada en ${planCardLast4}`
    : 'El plan se cobra por Mercado Pago al activarlo o renovarlo. IdentifiKte no guarda ninguna tarjeta: cada pago se completa en el checkout de Mercado Pago.';

  if (loading) return <div className="space-y-4"><Skeleton className="h-32 w-full rounded-2xl" /><Skeleton className="h-56 w-full rounded-2xl" /><Skeleton className="h-48 w-full rounded-2xl" /></div>;

  return (
    <div className="w-full">
      <PageErrorBanner message={error} onRetry={loadData} />

      <section className="border-b border-border-subtle py-5 first:pt-0 md:py-7">
        <h2 className="text-base font-bold text-text-primary">Plan actual</h2>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-primary/15 text-base font-bold text-brand-primary">{planLabel(subscription).slice(0, 3)}</span>
            <div><p className="text-base font-bold text-text-primary">{planLabel(subscription)} <span className="text-brand-primary">· {getSubscriptionStatusLabel(subscription)}</span></p><p className="mt-1 text-sm text-text-secondary">{periodEnd.date ? `${periodEnd.label}: ${periodEnd.date}` : 'Elegí un plan para activar la suscripción.'}</p></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="compact" onClick={() => setPlansOpen(true)}>Ver planes</Button>
            {subscription && <Button variant="danger" size="compact" onClick={handleCancelPlan} disabled={actionLoading || subscription.cancel_at_period_end}>{subscription.cancel_at_period_end ? 'Cancelación programada' : 'Cancelar plan'}</Button>}
          </div>
        </div>
        {periodEnd.hasPassed && subscription?.status === 'active' && <div role="status" className="mt-5 flex items-start gap-3 rounded-xl border border-warning/25 bg-warning/[0.08] px-4 py-3"><AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" /><p className="text-sm leading-6 text-text-secondary">El período de la suscripción venció. Las funciones de este plan requieren una suscripción vigente; los permisos comprados por evento se conservan. Podés consultar tu cuenta y los comprobantes en Historial de facturación.</p></div>}
      </section>

      <section className="border-b border-border-subtle py-5 md:py-7">
        <h2 className="text-base font-bold text-text-primary">Uso del plan</h2>
        <div className="mt-4 divide-y divide-border-subtle">
          <UsageRow icon={Users} label="Asistentes por evento" value={limitText(limits.max_attendees_per_event ?? limits.attendees, 'asistente')} />
          <UsageRow icon={CalendarDays} label="Eventos" value={limitText(limits.events, 'evento activo', 'eventos activos')} progress={limits.events < 0 ? 12 : 0} />
          <UsageRow icon={Users} label="Miembros del equipo" value={limitText(limits.staff, 'miembro', 'miembros')} />
        </div>
      </section>

      <section className="py-5 md:py-7">
        <h2 className="text-base font-bold text-text-primary">Facturación</h2>
        <div className="mt-4 divide-y divide-border-subtle">
          <div className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6"><div className="flex items-start gap-3"><CreditCard size={19} className="mt-0.5 shrink-0 text-text-secondary" /><div><p className="text-sm font-medium text-text-primary">Método de pago del plan</p><p className="mt-0.5 max-w-xl text-sm leading-6 text-text-secondary">{paymentMethod}</p></div></div><div className="shrink-0 sm:pt-0.5">{planNeedsPayment ? <Button variant="outline" size="compact" onClick={() => setPlansOpen(true)}>Renovar plan</Button> : <span className="inline-flex items-center rounded-md bg-success/10 px-2.5 py-1 text-xs font-bold text-success">Al día</span>}</div></div>
          <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3"><Link2 size={19} className="text-text-secondary" /><div><p className="text-sm font-medium text-text-primary">Cuenta para cobrar entradas</p><p className="mt-0.5 text-sm text-text-secondary">Conectá la cuenta de Mercado Pago de tu organización.</p></div></div><Button variant="outline" size="compact" onClick={() => setMercadoPagoOpen(true)}>Configurar Mercado Pago</Button></div>
          <div className="flex flex-col gap-3 py-4 last:pb-0 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3"><FileText size={19} className="text-text-secondary" /><div><p className="text-sm font-medium text-text-primary">Historial de facturación</p><p className="mt-0.5 text-sm text-text-secondary">{invoices.length ? `${invoices.length} comprobante${invoices.length === 1 ? '' : 's'} disponible${invoices.length === 1 ? '' : 's'}` : 'Todavía no hay comprobantes.'}</p></div></div><Button variant="outline" size="compact" onClick={() => setInvoicesOpen(true)} disabled={invoices.length === 0}>Ver comprobantes</Button></div>
        </div>
      </section>

      <OrganizationCommissionAccount />
      <Dialog isOpen={plansOpen} onClose={() => setPlansOpen(false)} title="Planes" description="Compará los planes y elegí el que mejor se adapte a tu organización." size="full" className="max-w-6xl">
        <PlanCards plans={plans} subscription={subscription} actionLoading={actionLoading} onChangePlan={handleChangePlan} onContactSales={handleContactSales} />
      </Dialog>

      <Dialog isOpen={invoicesOpen} onClose={() => setInvoicesOpen(false)} title="Comprobantes" description="Historial de la suscripción y sus cargos." size="wide">
        <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
          {invoices.map((invoice) => <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><span className="text-text-secondary">{dateFormatter.format(new Date(invoice.created_at))}</span><span className="font-semibold text-text-primary">{invoice.currency ? new Intl.NumberFormat('es-AR', { style: 'currency', currency: invoice.currency, maximumFractionDigits: 2 }).format(Number(invoice.amount || 0)) : 'Moneda no registrada'}</span><span className="rounded-md bg-brand-primary/10 px-2 py-1 text-xs font-bold text-brand-primary">{invoice.status}</span></div>)}
        </div>
      </Dialog>

      <Dialog isOpen={mercadoPagoOpen} onClose={() => setMercadoPagoOpen(false)} title="Cobros de eventos" description="Vinculá Mercado Pago para cobrar las entradas de tus eventos." size="wide">
        <OrgMercadoPagoSection />
      </Dialog>
    </div>
  );
}
