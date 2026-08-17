import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Input } from '../components/ui/Input';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { EmptyState } from '../components/ui/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import { Sidebar } from '../components/layout/Sidebar';
import { DollarSign, Activity, Users, Edit, Pause, Trash, Plus, Search, MoreHorizontal, ShieldCheck, Mail, Calendar, Play, Percent } from 'lucide-react';
import PageErrorBanner from '../components/PageErrorBanner';
import { PageLoader } from '../components/ui/PageLoader';
import { PageHeader } from '../components/ui/PageHeader';

export default function SaaSSuperAdminPage() {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [plans, setPlans] = useState([]);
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
      
      const [metricsRes, orgsRes, plansRes] = await Promise.all([
        api.get('/api/superadmin/saas/billing/metrics'),
        api.get('/api/superadmin/organizations'),
        api.get('/api/superadmin/saas/plans')
      ]);

      setMetrics(metricsRes.data.data);
      setOrganizations(orgsRes.data.data.organizations || orgsRes.data.data || []);
      setPlans(plansRes.data.data);
    } catch (err) {
      console.error(err);
      setError('Error al cargar datos del SaaS. Verifica tu conexión y tus permisos de superadmin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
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

  const formatMoney = (n) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(n || 0);

  const formatLimit = (limit) => {
    if (limit === undefined || limit === null) return 'N/A';
    return limit === -1 ? 'Ilimitado' : limit;
  };

  const filteredOrgs = useMemo(() => {
    let result = organizations;
    
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      result = result.filter(o => 
        o.name.toLowerCase().includes(term) || 
        (o.custom_domain && o.custom_domain.toLowerCase().includes(term))
      );
    }
    
    if (planFilter !== 'all') {
      result = result.filter(o => o.active_plan_id === planFilter);
    }
    
    if (statusFilter !== 'all') {
      result = result.filter(o => o.status === statusFilter);
    }
    
    return result.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }, [organizations, search, planFilter, statusFilter]);

  const sortedPlans = useMemo(() => {
    const planOrder = {
      starter: 1,
      pro: 2,
      business: 3,
      enterprise: 4,
    };

    return [...plans].sort((a, b) => {
      const nameA = a.name.toLowerCase();
      const nameB = b.name.toLowerCase();
      
      let orderA = 99;
      let orderB = 99;

      for (const [key, val] of Object.entries(planOrder)) {
        if (nameA.includes(key)) orderA = val;
        if (nameB.includes(key)) orderB = val;
      }
      return orderA - orderB;
    });
  }, [plans]);

  const hasActiveFilters = search || planFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-header-background pointer-events-none z-0 border-b border-border" />
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto relative z-10 custom-scrollbar flex flex-col">
        <PageHeader
          title="Panel SaaS"
          subtitle="Gestión global de la plataforma, organizaciones y facturación."
          actions={
            <Button 
              variant="primary" 
              leftIcon={<Plus size={16} />}
              onClick={() => setIsCreateOrgOpen(true)}
              className="px-6 shadow-brand-glow"
            >
              Nueva organización
            </Button>
          }
        />

        <PageErrorBanner message={error} onRetry={loadData} />

        {loading && organizations.length === 0 ? (
          <PageLoader text="Cargando métricas y organizaciones..." />
        ) : (
          <div className="space-y-8 max-w-[1600px] w-full mx-auto 2xl:mx-0">
            
            {/* KPI Metrics */}
            {metrics && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-surface border border-border rounded-xl p-5 flex items-center gap-4 shadow-sm hover:border-border-default transition-colors">
                  <div className="w-12 h-12 rounded-full bg-semantic-success/10 text-success flex items-center justify-center shrink-0">
                    <DollarSign size={24} />
                  </div>
                  <div>
                    <p className="text-xs text-text-muted font-bold uppercase tracking-wider">MRR Actual</p>
                    <p className="text-3xl font-black text-text-primary">{formatMoney(metrics.mrr)}</p>
                  </div>
                </div>
                
                <div className="bg-surface border border-border rounded-xl p-5 flex items-center gap-4 shadow-sm hover:border-border-default transition-colors">
                  <div className="w-12 h-12 rounded-full bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                    <Activity size={24} />
                  </div>
                  <div>
                    <p className="text-xs text-text-muted font-bold uppercase tracking-wider">Suscripciones Activas</p>
                    <p className="text-3xl font-black text-text-primary">{metrics.active_subscriptions}</p>
                  </div>
                </div>

                <div className="bg-surface border border-border rounded-xl p-5 flex items-center gap-4 shadow-sm hover:border-border-default transition-colors">
                  <div className="w-12 h-12 rounded-full bg-surface-elevated border border-border text-text-secondary flex items-center justify-center shrink-0">
                    <Users size={24} />
                  </div>
                  <div>
                    <p className="text-xs text-text-muted font-bold uppercase tracking-wider">Organizaciones</p>
                    <p className="text-3xl font-black text-text-primary">{organizations.length}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Organizations Section */}
            <section className="flex flex-col">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
                <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
                  <Users size={18} className="text-text-muted" />
                  Organizaciones
                </h2>
                
                {/* Tools Bar */}
                {organizations.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
                    <div className="relative w-full sm:w-64">
                      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                      <input
                        type="text"
                        placeholder="Buscar por nombre..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary text-text-primary"
                      />
                    </div>
                    
                    <select 
                      value={planFilter}
                      onChange={e => setPlanFilter(e.target.value)}
                      className="w-full sm:w-auto px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-brand-primary"
                    >
                      <option value="all">Todos los planes</option>
                      <option value="none">Sin plan activo</option>
                      {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    
                    <select 
                      value={statusFilter}
                      onChange={e => setStatusFilter(e.target.value)}
                      className="w-full sm:w-auto px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-brand-primary"
                    >
                      <option value="all">Todos los estados</option>
                      <option value="active">Activas</option>
                      <option value="suspended">Suspendidas</option>
                    </select>
                    
                    {hasActiveFilters && (
                      <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setPlanFilter('all'); setStatusFilter('all'); }} className="text-text-muted w-full sm:w-auto">
                        Limpiar
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* Table */}
              <div className="bg-surface border border-border rounded-xl overflow-hidden flex flex-col">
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
                      <thead className="text-xs text-text-muted uppercase tracking-wider bg-surface-elevated border-b border-border sticky top-0 z-10">
                        <tr>
                          <th className="px-6 py-4 font-semibold">Organización</th>
                          <th className="px-6 py-4 font-semibold">Estado</th>
                          <th className="px-6 py-4 font-semibold">Plan</th>
                          <th className="px-6 py-4 font-semibold">Límites del Plan</th>
                          <th className="px-6 py-4 font-semibold">Creación</th>
                          <th className="px-6 py-4 font-semibold text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle bg-background">
                        {filteredOrgs.map((org) => {
                          const plan = plans.find(p => p.id === org.active_plan_id);
                          const isActive = org.status !== 'suspended';
                          
                          return (
                            <tr key={org.id} className="hover:bg-surface-overlay transition-colors group">
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-full bg-surface-elevated border border-border flex items-center justify-center text-text-muted font-bold uppercase shrink-0">
                                    {org.name ? org.name.charAt(0) : '?'}
                                  </div>
                                  <div>
                                    <span className="font-semibold text-text-primary text-base block">{org.name}</span>
                                    {org.custom_domain && <span className="text-xs text-text-secondary block mt-0.5">{org.custom_domain}</span>}
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4">
                                <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium border ${
                                  isActive ? 'bg-semantic-success/10 text-success border-success/20' : 'bg-danger/10 text-danger border-danger/20'
                                }`}>
                                  {isActive ? 'Activo' : 'Suspendido'}
                                </span>
                              </td>
                              <td className="px-6 py-4">
                                {plan ? (
                                  <span className="inline-flex px-2.5 py-1 rounded-md text-xs font-semibold bg-surface border border-border text-text-primary shadow-sm">
                                    {plan.name}
                                  </span>
                                ) : (
                                  <span className="text-xs text-text-muted">Sin plan asignado</span>
                                )}
                              </td>
                              <td className="px-6 py-4">
                                {plan ? (
                                  <div className="flex flex-col gap-0.5 text-[11px] text-text-secondary">
                                    <span>Eventos: <strong className="text-text-primary">{formatLimit(plan.limits?.events)}</strong></span>
                                    <span>Staff: <strong className="text-text-primary">{formatLimit(plan.limits?.staff)}</strong></span>
                                    <span>Emails: <strong className="text-text-primary">{formatLimit(plan.limits?.emails)}</strong></span>
                                  </div>
                                ) : <span className="text-text-muted">-</span>}
                              </td>
                              <td className="px-6 py-4 text-text-secondary">
                                {new Date(org.created_at).toLocaleDateString('es-AR', { year: 'numeric', month: 'short', day: 'numeric' })}
                              </td>
                              <td className="px-6 py-4 text-right">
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
                {filteredOrgs.length > 0 && (
                  <div className="p-4 border-t border-border bg-surface-elevated/50 text-xs text-text-muted text-center">
                    Mostrando {filteredOrgs.length} organización(es)
                  </div>
                )}
              </div>
            </section>

            {/* Plans Section */}
            <section className="pt-8 border-t border-border">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
                    <ShieldCheck size={18} className="text-brand-primary" />
                    Catálogo de Planes
                  </h2>
                  <p className="text-sm text-text-secondary mt-1">Define los niveles de servicio y límites para los tenants.</p>
                </div>
                <Button size="sm" variant="secondary" leftIcon={<Plus size={16} />} onClick={() => setIsCreatePlanOpen(true)}>
                  Crear Plan
                </Button>
              </div>

              {plans.length === 0 ? (
                <div className="bg-surface border border-border rounded-xl p-8 text-center text-text-muted">
                  No existen planes creados.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {sortedPlans.map(plan => {
                    const isFree = plan.price === 0 || plan.price === '0';
                    const isEnterprise = plan.name.toLowerCase().includes('enterprise');
                    
                    return (
                      <div 
                        key={plan.id} 
                        className={`rounded-xl p-5 flex flex-col transition-all shadow-sm ${
                          isEnterprise 
                            ? 'bg-[#202827] border-2 border-brand-primary relative' 
                            : 'bg-surface border border-border hover:border-border-default'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <h3 className={`font-bold ${isEnterprise ? 'text-lg text-brand-primary' : 'text-base text-text-primary'}`}>
                              {plan.name}
                            </h3>
                            {isEnterprise && (
                              <span className="text-xs text-brand-primary/80 font-medium block mt-1">
                                Para grandes organizaciones
                              </span>
                            )}
                          </div>
                          <span className={`inline-flex px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider border ${
                            isEnterprise 
                              ? 'bg-brand-primary/10 text-brand-primary border-brand-primary/20'
                              : 'bg-surface-elevated text-text-secondary border-border'
                          }`}>
                            Activo
                          </span>
                        </div>
                        
                        <div className="mb-6 mt-auto">
                          <div className="flex items-end gap-1">
                            <span className="text-2xl font-black text-brand-primary">
                              {isEnterprise ? 'A medida' : isFree ? 'Gratis' : formatMoney(plan.price)}
                            </span>
                            {!isFree && !isEnterprise && <span className="text-sm text-text-muted font-medium mb-1">/mes</span>}
                          </div>
                        </div>

                        <div className="space-y-3 pt-4 border-t border-border-subtle">
                          <div className="flex items-center gap-2 text-sm text-text-secondary">
                            <Calendar size={14} className={isEnterprise ? 'text-brand-primary' : 'text-text-muted'} />
                            <span className="flex-1">Eventos:</span>
                            <strong className="text-text-primary">{isEnterprise ? 'A medida' : formatLimit(plan.limits?.events)}</strong>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-text-secondary">
                            <Users size={14} className={isEnterprise ? 'text-brand-primary' : 'text-text-muted'} />
                            <span className="flex-1">Staff por evento:</span>
                            <strong className="text-text-primary">{isEnterprise ? 'A medida' : formatLimit(plan.limits?.staff)}</strong>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-text-secondary">
                            <Mail size={14} className={isEnterprise ? 'text-brand-primary' : 'text-text-muted'} />
                            <span className="flex-1">Emails por mes:</span>
                            <strong className="text-text-primary">{isEnterprise ? 'A medida' : formatLimit(plan.limits?.emails)}</strong>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-text-secondary">
                            <Percent size={14} className={isEnterprise ? 'text-brand-primary' : 'text-text-muted'} />
                            <span className="flex-1">Comisión:</span>
                            <strong className="text-text-primary">{isEnterprise ? 'A medida' : `${plan.limits?.marketplace_fee_percent ?? 8}%`}</strong>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-text-secondary">
                            <Activity size={14} className={isEnterprise ? 'text-brand-primary' : 'text-text-muted'} />
                            <span className="flex-1">Eventos gratuitos:</span>
                            <strong className="text-text-primary">{isEnterprise ? 'A medida' : (plan.limits?.allows_free_events ? 'Sí' : 'No')}</strong>
                          </div>
                        </div>
                        
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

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
                  {plans.map(p => <option key={p.id} value={p.id}>{p.name} ({formatMoney(p.price)}/mes)</option>)}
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
                {plans.map(p => <option key={p.id} value={p.id}>{p.name} ({formatMoney(p.price)}/mes)</option>)}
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
