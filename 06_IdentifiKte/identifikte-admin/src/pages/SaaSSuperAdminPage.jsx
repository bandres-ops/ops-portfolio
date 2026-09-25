import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Input } from '../components/ui/Input';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { EmptyState } from '../components/ui/EmptyState';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import { Sidebar } from '../components/layout/Sidebar';
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  ChevronRight,
  CircleDollarSign,
  Code2,
  CreditCard,
  Edit,
  Mail,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  Server,
  Trash,
  Users,
} from 'lucide-react';
import PageErrorBanner from '../components/PageErrorBanner';
import { PageLoader } from '../components/ui/PageLoader';
import { PageHeader } from '../components/ui/PageHeader';
import {
  filterOrganizations,
  formatMoney,
  planMonthlyLabel,
  sortPlans,
} from '../utils/saasSuperAdminSelectors';

const iconToneClasses = {
  green: 'border-brand-primary/15 bg-brand-primary/10 text-brand-primary',
  neutral: 'border-border bg-surface-elevated text-text-secondary',
  red: 'border-danger/15 bg-danger/10 text-danger',
  amber: 'border-warning/15 bg-warning/10 text-warning',
  blue: 'border-blue-400/15 bg-blue-400/10 text-blue-400',
  purple: 'border-purple-400/15 bg-purple-400/10 text-purple-400',
};

function ControlMetric({ icon: Icon, label, value, tone = 'neutral' }) {
  return (
    <div className="flex min-h-[96px] items-center gap-4 rounded-xl border border-border bg-surface px-4 py-4 md:px-5">
      <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border ${iconToneClasses[tone]}`}>
        <Icon size={26} strokeWidth={1.8} aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-medium text-text-secondary">{label}</p>
        <p className="mt-0.5 text-[28px] font-bold leading-none tracking-tight text-text-primary">{value}</p>
      </div>
    </div>
  );
}

function AttentionRow({ icon: Icon, title, detail, tone, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-[70px] w-full items-center gap-4 border-t border-border-subtle px-1 text-left first:border-t-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/60"
    >
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${iconToneClasses[tone]}`}>
        <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-text-primary">{title}</span>
        <span className="mt-0.5 block text-sm text-text-secondary">{detail}</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-text-primary" aria-hidden="true" />
    </button>
  );
}

function HealthRow({ icon: Icon, label, detail, isOperational = true }) {
  return (
    <div className="grid min-h-[58px] grid-cols-[auto_100px_1fr_auto] items-center gap-3 border-t border-border-subtle first:border-t-0 max-sm:grid-cols-[auto_1fr_auto]">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-primary/10 text-brand-primary">
        <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="font-semibold text-text-primary">{label}</span>
      <span className="text-sm text-text-secondary max-sm:col-span-3 max-sm:pb-3 max-sm:pl-[52px]">{detail}</span>
      <span className={`inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium ${isOperational ? 'text-brand-primary' : 'text-warning'}`}>
        <span className={`h-2.5 w-2.5 rounded-full ${isOperational ? 'animate-pulse bg-brand-primary shadow-[0_0_10px_rgba(0,232,135,0.5)] motion-reduce:animate-none' : 'bg-warning'}`} />
        {isOperational ? 'Operativa' : 'Con incidencias'}
      </span>
    </div>
  );
}

export default function SaaSSuperAdminPage({ view = 'dashboard' }) {
  const organizationsOnly = view === 'organizations';
  const navigate = useNavigate();
  const [metrics, setMetrics] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [plans, setPlans] = useState([]);
  const [platformHealth, setPlatformHealth] = useState(null);
  const [isFailedNotificationsOpen, setIsFailedNotificationsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Dialog states
  const [isCreatePlanOpen, setIsCreatePlanOpen] = useState(false);
  const [isCreateOrgOpen, setIsCreateOrgOpen] = useState(false);
  const [isEditOrgOpen, setIsEditOrgOpen] = useState(false);
  const [isDeleteOrgOpen, setIsDeleteOrgOpen] = useState(false);
  const [isSuspendOrgOpen, setIsSuspendOrgOpen] = useState(false);
  
  // Form states
  const [newPlan, setNewPlan] = useState({ name: '', price: '', events_limit: '', staff_limit: '-1', emails_limit: '-1', marketplace_fee_percent: '8', allows_free_events: false });
  const [newOrg, setNewOrg] = useState({ name: '', ownerName: '', ownerEmail: '', ownerPassword: '', planId: '', currency: 'ARS' });
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [editOrgData, setEditOrgData] = useState({ name: '', active_plan_id: '', currency: 'ARS' });
  const [creating, setCreating] = useState(false);
  
  // Filter states
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  
  const toast = useToast();

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const [metricsRes, orgsRes, plansRes, healthRes] = await Promise.all([
        organizationsOnly ? Promise.resolve(null) : api.get('/api/superadmin/saas/billing/metrics'),
        api.get('/api/superadmin/organizations'),
        api.get('/api/superadmin/saas/plans'),
        organizationsOnly ? Promise.resolve(null) : api.get('/api/superadmin/platform-health'),
      ]);

      setMetrics(metricsRes?.data?.data || null);
      setOrganizations(orgsRes.data.data.organizations || orgsRes.data.data || []);
      setPlans(plansRes.data.data);
      setPlatformHealth(healthRes?.data?.data || null);
    } catch (err) {
      console.error(err);
      setError(organizationsOnly
        ? 'No pudimos cargar las organizaciones. Verifica tu conexión y vuelve a intentar.'
        : 'Error al cargar datos del SaaS. Verifica tu conexión y tus permisos de superadmin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    if (organizationsOnly) return undefined;
    const refreshId = window.setInterval(() => void loadData(), 30000);
    return () => window.clearInterval(refreshId);
  }, []);

  const handleCreatePlan = async (e) => {
    e.preventDefault();
    try {
      setCreating(true);
      await api.post('/api/superadmin/saas/plans', {
        name: newPlan.name,
        price: Number(newPlan.price),
        limits: { 
          events: Number(newPlan.events_limit),
          staff: Number(newPlan.staff_limit),
          emails: Number(newPlan.emails_limit),
          marketplace_fee_percent: Number(newPlan.marketplace_fee_percent),
          allows_free_events: Boolean(newPlan.allows_free_events)
        }
      });
      toast.success('Plan creado exitosamente');
      setIsCreatePlanOpen(false);
      setNewPlan({ name: '', price: '', events_limit: '', staff_limit: '-1', emails_limit: '-1', marketplace_fee_percent: '8', allows_free_events: false });
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.message || 'Error al crear el plan');
    } finally {
      setCreating(false);
    }
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    try {
      setCreating(true);
      await api.post('/api/superadmin/organizations', {
        name: newOrg.name,
        planId: newOrg.planId,
        currency: newOrg.currency,
        ownerFullName: newOrg.ownerName,
        ownerEmail: newOrg.ownerEmail,
        ownerPassword: newOrg.ownerPassword
      });

      toast.success('Organización creada exitosamente');
      setIsCreateOrgOpen(false);
      setNewOrg({ name: '', ownerName: '', ownerEmail: '', ownerPassword: '', planId: '', currency: 'ARS' });
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.message || 'Error al crear la organización');
    } finally {
      setCreating(false);
    }
  };

  const handleEditOrg = async (e) => {
    e.preventDefault();
    try {
      setCreating(true);
      await api.patch(`/api/superadmin/organizations/${selectedOrg.id}`, {
        name: editOrgData.name,
        active_plan_id: editOrgData.active_plan_id || null,
        currency: editOrgData.currency,
      });
      toast.success('Organización actualizada exitosamente');
      setIsEditOrgOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.message || 'Error al actualizar la organización');
    } finally {
      setCreating(false);
    }
  };

  const handleSuspendOrg = async () => {
    try {
      setCreating(true);
      await api.patch(`/api/superadmin/organizations/${selectedOrg.id}/status`);
      toast.success('Estado de la organización actualizado');
      setIsSuspendOrgOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.message || 'Error al cambiar estado');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteOrg = async () => {
    try {
      setCreating(true);
      await api.delete(`/api/superadmin/organizations/${selectedOrg.id}`);
      toast.success('Organización eliminada exitosamente');
      setIsDeleteOrgOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || err.response?.data?.message || 'Error al eliminar');
    } finally {
      setCreating(false);
    }
  };

  const filteredOrgs = useMemo(() => {
    return filterOrganizations(organizations, search, planFilter, statusFilter);
  }, [organizations, search, planFilter, statusFilter]);

  const sortedPlans = useMemo(() => {
    return sortPlans(plans);
  }, [plans]);

  const planCounts = useMemo(() => {
    return sortedPlans.map((plan) => ({
      ...plan,
      organizationCount: organizations.filter((organization) => organization.active_plan_id === plan.id).length,
    }));
  }, [organizations, sortedPlans]);

  const incidentCount = Number(metrics?.open_incidents ?? metrics?.openIncidents ?? 0);
  const failedNotifications = Number(platformHealth?.services?.email?.failedLast24h ?? metrics?.failed_notifications ?? metrics?.failedNotifications ?? 0);
  const overduePayments = Number(metrics?.overdue_payments ?? metrics?.overduePayments ?? 0);
  const platformIsOperational = platformHealth?.status === 'operational';
  const recentOrganizationActivity = organizations.filter((organization) => {
    const activityDate = new Date(organization.last_activity_at || organization.updated_at || organization.created_at);
    return Number.isFinite(activityDate.getTime()) && Date.now() - activityDate.getTime() <= 24 * 60 * 60 * 1000;
  }).length;
  const activeOrganizations = organizations.filter((organization) => !['suspended', 'canceled'].includes(organization.status)).length;
  const suspendedOrganizations = organizations.filter((organization) => organization.status === 'suspended').length;
  const overdueOrganizations = organizations.filter((organization) => organization.payment_status === 'overdue').length;

  const formatRelativeActivity = (organization) => {
    const activityDate = new Date(organization.last_activity_at || organization.updated_at || organization.created_at);
    if (!Number.isFinite(activityDate.getTime())) return 'Sin actividad reciente';
    const minutes = Math.max(0, Math.floor((Date.now() - activityDate.getTime()) / 60000));
    if (minutes < 1) return 'Última actividad ahora';
    if (minutes < 60) return `Última actividad hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Última actividad hace ${hours} h`;
    const days = Math.floor(hours / 24);
    return `Última actividad hace ${days} d`;
  };

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <Sidebar />
      <main className="relative z-10 flex min-w-0 flex-1 flex-col overflow-y-auto p-4 custom-scrollbar md:p-7 lg:p-8">
        <PageHeader
          badge={organizationsOnly ? 'SUPERADMIN' : undefined}
          title={organizationsOnly ? 'Organizaciones' : 'Centro de control'}
          subtitle={organizationsOnly
            ? 'Gestioná las organizaciones, sus planes y el estado de cada cuenta.'
            : 'Visión operativa de Identifikte y sus organizaciones.'}
          className="!mb-4 !border-b-0 !pb-0"
          actions={
            <Button 
              variant="primary" 
              leftIcon={<Plus size={16} />}
              onClick={() => setIsCreateOrgOpen(true)}
              className="min-h-11 px-6 shadow-brand-glow"
            >
              Nueva organización
            </Button>
          }
        />

        <PageErrorBanner message={error} onRetry={loadData} />

        {loading && organizations.length === 0 ? (
          <PageLoader text={organizationsOnly ? 'Cargando organizaciones…' : 'Cargando métricas y organizaciones…'} />
        ) : (
          <div className="w-full space-y-4">
            
            {/* KPI Metrics */}
            {organizationsOnly ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <ControlMetric icon={Building2} label="Organizaciones" value={organizations.length} tone="green" />
                <ControlMetric icon={Activity} label="Activas" value={activeOrganizations} />
                <ControlMetric icon={Pause} label="Suspendidas" value={suspendedOrganizations} tone="red" />
                <ControlMetric icon={CreditCard} label="Pagos pendientes" value={overdueOrganizations} tone="amber" />
              </div>
            ) : metrics && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <ControlMetric icon={CircleDollarSign} label="MRR mensual" value={formatMoney(metrics.mrr)} tone="green" />
                <ControlMetric icon={Building2} label="Organizaciones" value={organizations.length} />
                <ControlMetric icon={Users} label="Suscripciones activas" value={metrics.active_subscriptions} />
                <ControlMetric icon={AlertTriangle} label="Incidencias abiertas" value={incidentCount} tone="red" />
              </div>
            )}

            {!organizationsOnly && <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <section className="rounded-xl border border-border bg-surface px-5 py-4 md:px-6" aria-labelledby="attention-title">
                <div className="flex items-center justify-between pb-2">
                  <h2 id="attention-title" className="text-xl font-bold text-text-primary">Atención requerida</h2>
                  <ChevronRight size={20} className="text-text-secondary" aria-hidden="true" />
                </div>
                <AttentionRow
                  icon={CreditCard}
                  title="Pagos y facturación"
                  detail={overduePayments > 0 ? `${overduePayments} ${overduePayments === 1 ? 'pago vencido' : 'pagos vencidos'}` : '0 pagos vencidos · Todo al día'}
                  tone="amber"
                  onClick={() => navigate('/superadmin/reports')}
                />
                <AttentionRow
                  icon={Bell}
                  title="Notificaciones fallidas"
                  detail={`${failedNotifications} correos con error en las últimas 24 horas`}
                  tone="red"
                  onClick={() => setIsFailedNotificationsOpen(true)}
                />
                <AttentionRow
                  icon={Activity}
                  title="Actividad reciente en organizaciones"
                  detail={`${recentOrganizationActivity} ${recentOrganizationActivity === 1 ? 'actividad' : 'actividades'} en las últimas 24 horas`}
                  tone="blue"
                  onClick={() => navigate('/superadmin/audit')}
                />
              </section>

              <section className="rounded-xl border border-border bg-surface px-5 py-4 md:px-6" aria-labelledby="health-title">
                <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                  <h2 id="health-title" className="text-xl font-bold text-text-primary">Salud de la plataforma</h2>
                  <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${platformIsOperational ? 'bg-brand-primary/10 text-brand-primary' : 'bg-warning/10 text-warning'}`}>
                    <span className={`h-2.5 w-2.5 rounded-full ${platformIsOperational ? 'animate-pulse bg-brand-primary shadow-[0_0_10px_rgba(0,232,135,0.5)] motion-reduce:animate-none' : 'bg-warning'}`} />
                    {platformIsOperational ? 'Operativa' : 'Con incidencias'}
                  </span>
                </div>
                <HealthRow icon={Server} label="Plataforma" detail={platformHealth?.services?.platform?.detail || 'Verificando servicios centrales…'} isOperational={platformHealth?.services?.platform?.operational} />
                <HealthRow icon={Code2} label="API" detail={platformHealth?.services?.api?.detail || 'Verificando respuesta…'} isOperational={platformHealth?.services?.api?.operational} />
                <HealthRow icon={Mail} label="Correos" detail={platformHealth?.services?.email?.detail || 'Verificando entregas…'} isOperational={platformHealth?.services?.email?.operational} />
                <HealthRow icon={CreditCard} label="Pagos" detail={platformHealth?.services?.payments?.detail || 'Verificando cobros…'} isOperational={platformHealth?.services?.payments?.operational} />
              </section>
            </div>}

            {/* Organizations Section */}
            <section id="organizations" className="flex scroll-mt-4 flex-col rounded-xl border border-border bg-surface p-4 md:p-5">
              <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h2 className="text-xl font-bold text-text-primary">{organizationsOnly ? 'Directorio de organizaciones' : 'Organizaciones'}</h2>
                    {organizationsOnly && <p className="mt-1 text-sm text-text-secondary">Administrá el acceso, plan y estado comercial de cada organización.</p>}
                  </div>
                
                {/* Tools Bar */}
                {organizations.length > 0 && (
                  <div className="flex w-full flex-col items-stretch gap-2 sm:flex-row lg:w-auto">
                    <div className="relative w-full sm:w-72">
                      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                      <input
                        type="text"
                        placeholder="Buscar organizaciones..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="min-h-11 w-full rounded-lg border border-border bg-background py-2 pl-9 pr-4 text-sm text-text-primary focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      />
                    </div>
                    {organizationsOnly && (
                      <select
                        value={planFilter}
                        onChange={(event) => setPlanFilter(event.target.value)}
                        aria-label="Filtrar por plan"
                        className="min-h-11 rounded-lg border border-border bg-background px-3 text-sm text-text-secondary outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                      >
                        <option value="all">Todos los planes</option>
                        {sortedPlans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                      </select>
                    )}
                    <div className="grid grid-cols-2 gap-2 sm:flex" role="group" aria-label="Filtrar organizaciones por estado">
                      {[
                        ['all', 'Todas'],
                        ['active', 'Activas'],
                        ['suspended', 'Suspendidas'],
                        ['canceled', 'Canceladas'],
                      ].map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setStatusFilter(value)}
                          aria-pressed={statusFilter === value}
                          className={`min-h-11 rounded-lg border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/60 ${
                            statusFilter === value
                              ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                              : 'border-border bg-background text-text-secondary hover:border-border-default hover:text-text-primary'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Table */}
              <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-background">
                {organizations.length === 0 ? (
                  <div className="py-16">
                    <EmptyState 
                      icon={Users} 
                      title="No hay organizaciones" 
                      message="Crea la primera organización para comenzar a utilizar la plataforma."
                    />
                  </div>
                ) : filteredOrgs.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    <div className="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center text-text-muted mb-4">
                      <Search size={32} />
                    </div>
                    <h3 className="text-lg font-bold text-text-primary mb-2">Sin coincidencias</h3>
                    <p className="text-sm text-text-secondary mb-6">No encontramos organizaciones con esos filtros.</p>
                    <Button variant="secondary" onClick={() => { setSearch(''); setPlanFilter('all'); setStatusFilter('all'); }}>Limpiar Filtros</Button>
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[600px] custom-scrollbar">
                    <table className="w-full text-sm text-left">
                      <thead className="sticky top-0 z-10 border-b border-border bg-surface-elevated text-sm text-text-secondary">
                        <tr>
                          <th className="px-5 py-3.5 font-medium">Organización</th>
                          <th className="px-5 py-3.5 font-medium">Plan</th>
                          <th className="px-5 py-3.5 font-medium">Estado de salud</th>
                          <th className="px-5 py-3.5 font-medium">Actividad</th>
                          <th className="px-5 py-3.5 font-medium">Estado de pago</th>
                          <th className="px-5 py-3.5 text-right font-medium">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle bg-background">
                        {filteredOrgs.map((org) => {
                          const plan = plans.find(p => p.id === org.active_plan_id);
                          const isActive = org.status !== 'suspended';
                          
                          return (
                            <tr key={org.id} className="hover:bg-surface-overlay transition-colors group">
                              <td className="px-5 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface-elevated font-semibold uppercase text-text-secondary">
                                    {org.name ? org.name.slice(0, 2) : '?'}
                                  </div>
                                  <div>
                                    <span className="block font-semibold text-text-primary">{org.name}</span>
                                    {org.custom_domain && <span className="text-xs text-text-secondary block mt-0.5">{org.custom_domain}</span>}
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-3">
                                {plan ? (
                                  <span className="inline-flex rounded-full border border-blue-400/15 bg-blue-400/10 px-3 py-1 text-xs font-medium text-blue-300">
                                    {plan.name}
                                  </span>
                                ) : (
                                  <span className="text-xs text-text-muted">Sin plan asignado</span>
                                )}
                              </td>
                              <td className="px-5 py-3">
                                <span className={`inline-flex items-center gap-2 text-sm font-medium ${isActive ? 'text-brand-primary' : 'text-danger'}`}>
                                  <span className={`h-2.5 w-2.5 rounded-full ${isActive ? 'bg-brand-primary' : 'bg-danger'}`} />
                                  {isActive ? 'Activa' : 'Suspendida'}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-5 py-3 text-sm text-text-secondary">
                                {formatRelativeActivity(org)}
                              </td>
                              <td className="px-5 py-3">
                                <span className={`inline-flex items-center gap-2 text-sm font-medium ${org.payment_status === 'overdue' ? 'text-warning' : 'text-brand-primary'}`}>
                                  <span className={`h-2.5 w-2.5 rounded-full ${org.payment_status === 'overdue' ? 'bg-warning' : 'bg-brand-primary'}`} />
                                  {org.payment_status === 'overdue' ? 'Pago pendiente' : 'Al día'}
                                </span>
                              </td>
                              <td className="px-5 py-3 text-right">
                                <DropdownMenu
                                  trigger={
                                    <Button variant="ghost" size="sm" className="px-2">
                                      <MoreHorizontal size={18} className="text-text-muted group-hover:text-text-primary" />
                                    </Button>
                                  }
                                  align="right"
                                >
                                  <DropdownItem icon={<Edit size={14} />} onClick={() => { setSelectedOrg(org); setEditOrgData({ name: org.name, active_plan_id: org.active_plan_id || '', currency: org.currency || 'ARS' }); setIsEditOrgOpen(true); }}>
                                    Editar / Cambiar Plan
                                  </DropdownItem>
                                  <div className="pt-1 mt-1 border-t border-border">
                                    {isActive ? (
                                      <DropdownItem icon={<Pause size={14} />} onClick={() => { setSelectedOrg(org); setIsSuspendOrgOpen(true); }} className="text-warning hover:bg-warning/10">
                                        Suspender organización
                                      </DropdownItem>
                                    ) : (
                                      <DropdownItem icon={<Play size={14} />} onClick={() => { setSelectedOrg(org); setIsSuspendOrgOpen(true); }} className="text-success hover:bg-success/10">
                                        Reactivar organización
                                      </DropdownItem>
                                    )}
                                    <DropdownItem icon={<Trash size={14} />} onClick={() => { setSelectedOrg(org); setIsDeleteOrgOpen(true); }} className="text-danger hover:bg-danger/10">
                                      Eliminar organización
                                    </DropdownItem>
                                  </div>
                                </DropdownMenu>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {/* Plans Section */}
            {!organizationsOnly && <section className="rounded-xl border border-border bg-surface p-4 md:p-5">
              <div className="mb-3 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-xl font-bold text-text-primary">Planes</h2>
                  <p className="mt-1 text-sm text-text-secondary">Resumen de organizaciones por plan.</p>
                </div>
                <Button size="sm" variant="secondary" leftIcon={<Plus size={16} />} onClick={() => setIsCreatePlanOpen(true)}>
                  Crear plan
                </Button>
              </div>

              {plans.length === 0 ? (
                <div className="bg-surface border border-border rounded-xl p-8 text-center text-text-muted">
                  No existen planes creados.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {planCounts.map((plan) => {
                    const isPro = plan.plan_code === 'pro' || plan.name?.toLowerCase().includes('pro');
                    const isEnterprise = plan.plan_code === 'enterprise' || plan.billing_mode === 'custom';
                    const tone = isEnterprise ? 'purple' : isPro ? 'green' : 'neutral';
                    return (
                      <div
                        key={plan.id}
                        className="flex min-h-[82px] items-center gap-4 rounded-xl border border-border bg-background px-4"
                      >
                        <span className={`flex h-13 w-13 shrink-0 items-center justify-center rounded-xl border ${iconToneClasses[tone]}`}>
                          <Users size={24} strokeWidth={1.8} aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold text-text-primary">{plan.name}</span>
                          <span className="mt-1 flex items-baseline gap-2">
                            <strong className="text-2xl leading-none text-text-primary">{plan.organizationCount}</strong>
                            <span className="text-sm text-text-secondary">
                              {plan.organizationCount === 1 ? 'organización' : 'organizaciones'}
                            </span>
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>}
          </div>
        )}
      </main>

      <Dialog
        isOpen={isFailedNotificationsOpen}
        onClose={() => setIsFailedNotificationsOpen(false)}
        title="Notificaciones fallidas"
        description="Correos que el proveedor no pudo entregar durante las últimas 24 horas. La lista se actualiza automáticamente."
        size="wide"
      >
        <div className="space-y-3">
          {(platformHealth?.failedNotifications || []).map((notification) => (
            <article key={notification.id} className="rounded-xl border border-danger/20 bg-danger/[.04] p-4">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-text-primary">{notification.subject || 'Correo sin asunto'}</p><p className="mt-1 text-xs text-text-secondary">{notification.organization_name || 'Organización no disponible'} · {notification.to_email}</p></div><span className="shrink-0 text-[11px] text-text-muted">{new Date(notification.created_at).toLocaleString('es-AR')}</span></div>
              <p className="mt-3 rounded-lg bg-background/60 px-3 py-2 text-xs text-text-secondary">{notification.error_message || 'El proveedor no informó el motivo.'}</p>
            </article>
          ))}
          {!(platformHealth?.failedNotifications || []).length && <div className="rounded-xl border border-brand-primary/20 bg-brand-primary/[.05] px-4 py-10 text-center"><Mail className="mx-auto text-brand-primary" size={28} /><p className="mt-3 text-sm font-bold text-text-primary">No hay entregas fallidas</p><p className="mt-1 text-xs text-text-secondary">No se registraron errores de correo durante las últimas 24 horas.</p></div>}
        </div>
      </Dialog>

      {/* Plan Creation Dialog */}
      <Dialog isOpen={isCreatePlanOpen} onClose={() => setIsCreatePlanOpen(false)} title="Crear Nuevo Plan">
        <form onSubmit={handleCreatePlan} className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Nombre del Plan</label>
            <Input required placeholder="Ej: Enterprise" value={newPlan.name} onChange={e => setNewPlan({...newPlan, name: e.target.value})} disabled={creating} />
          </div>
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Precio Mensual (USD)</label>
            <Input type="number" required placeholder="0.00" min="0" step="0.01" value={newPlan.price} onChange={e => setNewPlan({...newPlan, price: e.target.value})} disabled={creating} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Eventos (-1 = Ilimitado)</label>
              <Input type="number" required placeholder="1" min="-1" value={newPlan.events_limit} onChange={e => setNewPlan({...newPlan, events_limit: e.target.value})} disabled={creating} />
            </div>
            <div>
              <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Staff (-1 = Ilimitado)</label>
              <Input type="number" required placeholder="5" min="-1" value={newPlan.staff_limit} onChange={e => setNewPlan({...newPlan, staff_limit: e.target.value})} disabled={creating} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Emails (-1 = Ilimitado)</label>
              <Input type="number" required placeholder="5000" min="-1" value={newPlan.emails_limit} onChange={e => setNewPlan({...newPlan, emails_limit: e.target.value})} disabled={creating} />
            </div>
            <div>
              <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Comisión (%)</label>
              <Input type="number" required placeholder="8" min="0" max="100" step="0.01" value={newPlan.marketplace_fee_percent} onChange={e => setNewPlan({...newPlan, marketplace_fee_percent: e.target.value})} disabled={creating} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input 
              type="checkbox" 
              id="allowsFreeEvents"
              checked={newPlan.allows_free_events}
              onChange={e => setNewPlan({...newPlan, allows_free_events: e.target.checked})}
              disabled={creating}
              className="w-4 h-4 rounded border-border text-brand-primary focus:ring-brand-primary"
            />
            <label htmlFor="allowsFreeEvents" className="text-sm font-bold text-text-secondary">
              Permitir eventos gratuitos (entradas con costo $0)
            </label>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsCreatePlanOpen(false)} disabled={creating}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={creating}>{creating ? 'Creando...' : 'Crear Plan'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Organization Creation Dialog */}
      <Dialog isOpen={isCreateOrgOpen} onClose={() => setIsCreateOrgOpen(false)} title="Nueva Organización" description="Crea un nuevo tenant y asigna una cuenta de dueño inicial.">
        <form onSubmit={handleCreateOrg} className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Nombre de la Organización</label>
            <Input required placeholder="Ej: Acme Corp" value={newOrg.name} onChange={e => setNewOrg({...newOrg, name: e.target.value})} disabled={creating} />
          </div>
          <div className="pt-2 border-t border-border mt-4">
            <h3 className="text-sm font-bold text-text-secondary mb-3 uppercase tracking-wider">Cuenta del Dueño</h3>
            <div className="space-y-3">
              <Input required placeholder="Nombre Completo" value={newOrg.ownerName} onChange={e => setNewOrg({...newOrg, ownerName: e.target.value})} disabled={creating} />
              <Input type="email" required placeholder="admin@empresa.com" value={newOrg.ownerEmail} onChange={e => setNewOrg({...newOrg, ownerEmail: e.target.value})} disabled={creating} />
              <Input type="password" required placeholder="Contraseña (Mínimo 8 caracteres)" minLength={8} value={newOrg.ownerPassword} onChange={e => setNewOrg({...newOrg, ownerPassword: e.target.value})} disabled={creating} />
            </div>
          </div>
          <div className="pt-2 border-t border-border mt-4">
            <h3 className="text-sm font-bold text-text-secondary mb-3 uppercase tracking-wider">Configuración</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Plan Inicial</label>
                <select 
                  className="w-full h-11 bg-input-background border border-border rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary"
                  required value={newOrg.planId} onChange={e => setNewOrg({...newOrg, planId: e.target.value})} disabled={creating}
                >
                  <option value="">-- Selecciona un plan --</option>
                  {plans.map(p => <option key={p.id} value={p.id}>{p.name} ({planMonthlyLabel(p)})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Moneda</label>
                <select
                  className="w-full h-11 bg-input-background border border-border rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary"
                  required value={newOrg.currency} onChange={e => setNewOrg({...newOrg, currency: e.target.value})} disabled={creating}
                >
                  <option value="ARS">ARS - Pesos Argentinos</option>
                  <option value="MXN">MXN - Pesos Mexicanos</option>
                  <option value="COP">COP - Pesos Colombianos</option>
                  <option value="CLP">CLP - Pesos Chilenos</option>
                  <option value="USD">USD - Dólares</option>
                  <option value="EUR">EUR - Euros</option>
                </select>
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsCreateOrgOpen(false)} disabled={creating}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={creating}>{creating ? 'Creando...' : 'Crear Organización'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Edit Organization Dialog */}
      <Dialog isOpen={isEditOrgOpen} onClose={() => setIsEditOrgOpen(false)} title="Editar Organización">
        <form onSubmit={handleEditOrg} className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Nombre de la Organización</label>
            <Input required value={editOrgData.name} onChange={e => setEditOrgData({...editOrgData, name: e.target.value})} disabled={creating} />
          </div>
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Plan Asignado</label>
              <select
                className="w-full h-11 bg-input-background border border-border rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary"
                value={editOrgData.active_plan_id} onChange={e => setEditOrgData({...editOrgData, active_plan_id: e.target.value})} disabled={creating}
              >
                <option value="">-- Sin plan --</option>
                {plans.map(p => <option key={p.id} value={p.id}>{p.name} ({planMonthlyLabel(p)})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Moneda Base</label>
              <select
                className="w-full h-11 bg-input-background border border-border rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary"
                required value={editOrgData.currency} onChange={e => setEditOrgData({...editOrgData, currency: e.target.value})} disabled={creating}
              >
                <option value="ARS">ARS</option>
                <option value="MXN">MXN</option>
                <option value="COP">COP</option>
                <option value="CLP">CLP</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsEditOrgOpen(false)} disabled={creating}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={creating}>{creating ? 'Guardando...' : 'Guardar Cambios'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Suspend Confirmation Dialog */}
      <Dialog isOpen={isSuspendOrgOpen} onClose={() => setIsSuspendOrgOpen(false)} title={selectedOrg?.status === 'suspended' ? 'Reactivar Organización' : 'Suspender Organización'}>
        <div className="space-y-4">
          <p className="text-text-secondary">
            {selectedOrg?.status === 'suspended' 
              ? `¿Estás seguro que deseas reactivar la organización "${selectedOrg?.name}"? Los usuarios podrán volver a acceder al sistema y los eventos públicos se reactivarán.`
              : `¿Estás seguro que deseas suspender la organización "${selectedOrg?.name}"? Perderán el acceso al panel y los eventos públicos dejarán de funcionar temporalmente.`}
          </p>
          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsSuspendOrgOpen(false)} disabled={creating}>Cancelar</Button>
            <Button type="button" variant="primary" className={selectedOrg?.status === 'suspended' ? 'bg-success text-white border-none' : 'bg-warning text-white border-none hover:bg-warning/80'} disabled={creating} onClick={handleSuspendOrg}>
              {creating ? 'Procesando...' : (selectedOrg?.status === 'suspended' ? 'Sí, Reactivar' : 'Sí, Suspender')}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog isOpen={isDeleteOrgOpen} onClose={() => setIsDeleteOrgOpen(false)} title="Eliminar Organización">
        <div className="space-y-4">
          <div className="p-4 bg-danger/10 border border-danger/20 rounded-xl text-danger text-sm flex gap-3">
            <Trash size={20} className="shrink-0" />
            <p><strong>¡Atención! Esta acción es altamente destructiva.</strong><br/>
            ¿Estás seguro que deseas eliminar la organización "{selectedOrg?.name}"? Se realizará un borrado lógico (soft-delete), pero el tenant ya no estará disponible en el sistema.</p>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsDeleteOrgOpen(false)} disabled={creating}>Cancelar</Button>
            <Button type="button" variant="primary" className="bg-danger text-white border-none hover:bg-danger/80" disabled={creating} onClick={handleDeleteOrg}>
              {creating ? 'Eliminando...' : 'Sí, Eliminar Definitivamente'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
