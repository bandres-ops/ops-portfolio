import React, { useState, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Dialog } from '../components/ui/Dialog';
import { Input } from '../components/ui/Input';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api from '../services/api';
import { Sidebar } from '../components/layout/Sidebar';
import { Check, X, Server, DollarSign, Activity, Users, Edit, Pause, Trash } from 'lucide-react';
import PageErrorBanner from '../components/PageErrorBanner';
import { Skeleton } from '../components/ui/Skeleton';
import { PageLoader } from '../components/ui/PageLoader';

export default function SaaSSuperAdminPage() {
  const { user } = useAuth();
  const [metrics, setMetrics] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isCreatePlanOpen, setIsCreatePlanOpen] = useState(false);
  const [isCreateOrgOpen, setIsCreateOrgOpen] = useState(false);
  const [newPlan, setNewPlan] = useState({ name: '', price: '', events_limit: '' });
  const [newOrg, setNewOrg] = useState({ name: '', ownerName: '', ownerEmail: '', ownerPassword: '', planId: '', currency: 'ARS' });
  const [isEditOrgOpen, setIsEditOrgOpen] = useState(false);
  const [isDeleteOrgOpen, setIsDeleteOrgOpen] = useState(false);
  const [isSuspendOrgOpen, setIsSuspendOrgOpen] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [editOrgData, setEditOrgData] = useState({ name: '', active_plan_id: '', currency: 'ARS' });
  const [creating, setCreating] = useState(false);
  const toast = useToast();
  const parentRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count: organizations.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64,
    overscan: 5,
  });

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
      setError('Error al cargar datos del SaaS');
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
        limits: { events_limit: Number(newPlan.events_limit) }
      });
      toast.success('Plan creado exitosamente');
      setIsCreatePlanOpen(false);
      setNewPlan({ name: '', price: '', events_limit: '' });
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
      // 1. Create Organization (and assign plan simultaneously)
      const orgRes = await api.post('/api/superadmin/organizations', {
        name: newOrg.name,
        planId: newOrg.planId,
        currency: newOrg.currency
      });
      const orgId = orgRes.data.data.organization.id;

      // 2. Create Owner
      await api.post(`/api/superadmin/organizations/${orgId}/owner`, {
        fullName: newOrg.ownerName,
        email: newOrg.ownerEmail,
        password: newOrg.ownerPassword
      });

      toast.success('Organización creada exitosamente');
      setIsCreateOrgOpen(false);
      setNewOrg({ name: '', ownerName: '', ownerEmail: '', ownerPassword: '', planId: '' });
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
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'USD' }).format(n || 0);

  return (
    <div className="flex h-screen bg-surface-base relative page-transition-enter overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Panel SaaS</h1>
            <p className="text-text-secondary mt-1 font-medium">Gestión global de la plataforma</p>
          </div>
          <Button 
            id="huge-create-tenant-btn" 
            variant="primary" 
            onClick={() => setIsCreateOrgOpen(true)}
          >
            Nueva organización
          </Button>
        </div>

        <PageErrorBanner message={error} onRetry={loadData} />

        {loading ? (
          <PageLoader text="Cargando métricas..." />
        ) : (
          <>
            {metrics && (
              <div className="flex flex-col md:flex-row items-center justify-between bg-surface-overlay border border-border-default shadow-sm rounded-xl p-4 md:p-6 mb-8 gap-6 md:gap-0 divide-y md:divide-y-0 md:divide-x divide-border-subtle">
                <div className="flex-1 px-4 text-center md:text-left w-full">
                  <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center md:justify-start gap-2">
                    <DollarSign size={14} className="text-[#00E887]" />
                    MRR
                  </p>
                  <p className="text-2xl font-black text-text-primary">{formatMoney(metrics.mrr)}</p>
                </div>
                <div className="flex-1 px-4 text-center md:text-left w-full pt-4 md:pt-0">
                  <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center md:justify-start gap-2">
                    <Activity size={14} className="text-[#00E887]" />
                    Suscripciones activas
                  </p>
                  <p className="text-2xl font-black text-text-primary">{metrics.active_subscriptions}</p>
                </div>
                <div className="flex-1 px-4 text-center md:text-left w-full pt-4 md:pt-0">
                  <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center md:justify-start gap-2">
                    <Users size={14} className="text-[#9B5CFF]" />
                    Organizaciones
                  </p>
                  <p className="text-2xl font-black text-text-primary">{organizations.length}</p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-4 gap-8">
              {/* Organizaciones List */}
              <div className="xl:col-span-3">
                <div className="mb-4">
                  <h2 className="text-lg font-bold text-text-primary">Organizaciones</h2>
                </div>
                <div 
                  ref={parentRef}
                  className="overflow-auto max-h-[500px] w-full bg-surface-base border border-border-subtle rounded-xl"
                >
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface-elevated/50 text-[11px] font-bold uppercase tracking-wider text-text-tertiary sticky top-0 z-10">
                      <tr>
                        <th className="px-5 py-3 whitespace-nowrap">Organización</th>
                        <th className="px-5 py-3 whitespace-nowrap">Plan</th>
                        <th className="px-5 py-3 whitespace-nowrap">Dominio</th>
                        <th className="px-5 py-3 whitespace-nowrap">Creada</th>
                        <th className="px-5 py-3 whitespace-nowrap text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {rowVirtualizer.getVirtualItems().length > 0 && (
                        <tr style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }} />
                      )}
                      {rowVirtualizer.getVirtualItems().map(virtualRow => {
                        const org = organizations[virtualRow.index];
                        const plan = plans.find(p => p.id === org.active_plan_id);
                        return (
                          <tr 
                            key={org.id} 
                            ref={rowVirtualizer.measureElement}
                            data-index={virtualRow.index}
                            className="hover:bg-surface-elevated transition-colors group"
                          >
                            <td className="px-5 py-4 font-medium text-text-primary">{org.name}</td>
                            <td className="px-5 py-4">
                              <span className="px-2 py-0.5 bg-surface-elevated text-text-secondary text-xs font-semibold rounded-md border border-border-default">
                                {plan ? plan.name : 'N/A'}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-[13px] font-mono text-text-tertiary">{org.custom_domain || 'Por defecto'}</td>
                            <td className="px-5 py-4 text-[13px] text-text-tertiary">
                              {new Date(org.created_at).toLocaleDateString()}
                            </td>
                            <td className="px-5 py-4 text-right">
                              <div className="flex justify-end gap-1 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                                <button className="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-overlay rounded transition-colors" title="Editar" onClick={(e) => { e.stopPropagation(); setSelectedOrg(org); setEditOrgData({ name: org.name, active_plan_id: org.active_plan_id || '', currency: org.currency || 'ARS' }); setIsEditOrgOpen(true); }}>
                                  <Edit className="w-4 h-4" />
                                </button>
                                <button className="p-1.5 text-text-tertiary hover:text-semantic-warning hover:bg-semantic-warning/10 rounded transition-colors" title={org.status === 'suspended' ? 'Activar' : 'Suspender'} onClick={(e) => { e.stopPropagation(); setSelectedOrg(org); setIsSuspendOrgOpen(true); }}>
                                  <Pause className="w-4 h-4" />
                                </button>
                                <button className="p-1.5 text-text-tertiary hover:text-semantic-error hover:bg-semantic-error/10 rounded transition-colors" title="Eliminar" onClick={(e) => { e.stopPropagation(); setSelectedOrg(org); setIsDeleteOrgOpen(true); }}>
                                  <Trash className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {rowVirtualizer.getVirtualItems().length > 0 && (
                        <tr style={{ height: `${rowVirtualizer.getTotalSize() - rowVirtualizer.getVirtualItems()[rowVirtualizer.getVirtualItems().length - 1].end}px` }} />
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Plans */}
              <div className="xl:col-span-1">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold text-text-primary">Planes</h2>
                  <Button size="compact" variant="secondary" onClick={() => setIsCreatePlanOpen(true)}>Nuevo</Button>
                </div>
                <div className="flex flex-col gap-3">
                  {plans.map(plan => (
                    <div key={plan.id} className="p-4 border border-border-subtle rounded-xl flex flex-col gap-2 bg-surface-base hover:border-border-default transition-colors">
                      <div className="flex justify-between items-start">
                        <span className="font-semibold text-sm text-text-primary">{plan.name}</span>
                        <span className="font-bold text-[13px] text-[#00E887]">{formatMoney(plan.price)}/mo</span>
                      </div>
                      <div className="text-[11px] font-medium text-text-tertiary grid grid-cols-2 gap-y-1">
                        <div>Eventos: <span className="text-text-secondary">{plan.limits.events === -1 ? '∞' : plan.limits.events}</span></div>
                        <div>Staff: <span className="text-text-secondary">{plan.limits.staff === -1 ? '∞' : plan.limits.staff}</span></div>
                        <div>Emails: <span className="text-text-secondary">{plan.limits.emails === -1 ? '∞' : plan.limits.emails}</span></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Plan Creation Dialog */}
      <Dialog isOpen={isCreatePlanOpen} onClose={() => setIsCreatePlanOpen(false)} title="Crear Nuevo Plan">
        <form onSubmit={handleCreatePlan} className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Nombre del Plan</label>
            <Input 
              required 
              placeholder="Ej: Enterprise"
              value={newPlan.name} 
              onChange={e => setNewPlan({...newPlan, name: e.target.value})} 
            />
          </div>
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Precio Mensual (USD)</label>
            <Input 
              type="number" 
              required 
              placeholder="0.00"
              min="0"
              step="0.01"
              value={newPlan.price} 
              onChange={e => setNewPlan({...newPlan, price: e.target.value})} 
            />
          </div>
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Límite de Eventos Simultáneos</label>
            <Input 
              type="number" 
              required 
              placeholder="1"
              min="1"
              value={newPlan.events_limit} 
              onChange={e => setNewPlan({...newPlan, events_limit: e.target.value})} 
            />
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsCreatePlanOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? 'Creando...' : 'Crear Plan'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Organization Creation Dialog */}
      <Dialog isOpen={isCreateOrgOpen} onClose={() => setIsCreateOrgOpen(false)} title="Nueva Organización (Tenant)">
        <form onSubmit={handleCreateOrg} className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Nombre de la Organización</label>
            <Input 
              required 
              placeholder="Ej: Acme Corp"
              value={newOrg.name} 
              onChange={e => setNewOrg({...newOrg, name: e.target.value})} 
            />
          </div>
          <div className="pt-2 border-t border-border-subtle mt-2">
            <h3 className="text-sm font-bold text-text-secondary mb-3 uppercase tracking-wider">Cuenta del Dueño</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Nombre Completo</label>
                <Input 
                  required 
                  placeholder="Ej: Juan Pérez"
                  value={newOrg.ownerName} 
                  onChange={e => setNewOrg({...newOrg, ownerName: e.target.value})} 
                />
              </div>
              <div>
                <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Email (Login)</label>
                <Input 
                  type="email" 
                  required 
                  placeholder="admin@empresa.com"
                  value={newOrg.ownerEmail} 
                  onChange={e => setNewOrg({...newOrg, ownerEmail: e.target.value})} 
                />
              </div>
              <div>
                <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Contraseña</label>
                <Input 
                  type="password" 
                  required 
                  placeholder="Mínimo 8 caracteres"
                  minLength={8}
                  value={newOrg.ownerPassword} 
                  onChange={e => setNewOrg({...newOrg, ownerPassword: e.target.value})} 
                />
              </div>
            </div>
          </div>
          <div className="pt-2 border-t border-border-subtle mt-2">
            <h3 className="text-sm font-bold text-text-secondary mb-3 uppercase tracking-wider">Asignación de Plan</h3>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Plan Inicial</label>
            <select 
              className="w-full h-11 bg-surface-base border border-border-subtle rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all"
              required
              value={newOrg.planId}
              onChange={e => setNewOrg({...newOrg, planId: e.target.value})}
            >
              <option value="">-- Selecciona un plan --</option>
              {plans.map(p => (
                <option key={p.id} value={p.id}>{p.name} (${p.price}/mes)</option>
              ))}
            </select>
          </div>

          <div className="pt-2 border-t border-border-subtle mt-2">
            <h3 className="text-sm font-bold text-text-secondary mb-3 uppercase tracking-wider">Moneda</h3>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Moneda de la Organización</label>
            <select
              className="w-full h-11 bg-surface-base border border-border-subtle rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all"
              required
              value={newOrg.currency}
              onChange={e => setNewOrg({...newOrg, currency: e.target.value})}
            >
              <option value="ARS">ARS - Pesos Argentinos</option>
              <option value="MXN">MXN - Pesos Mexicanos</option>
              <option value="COP">COP - Pesos Colombianos</option>
              <option value="CLP">CLP - Pesos Chilenos</option>
              <option value="USD">USD - Dólares Estadounidenses</option>
              <option value="EUR">EUR - Euros</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsCreateOrgOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={creating}>
              {creating ? 'Creando...' : 'Crear Tenant'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Edit Organization Dialog */}
      <Dialog isOpen={isEditOrgOpen} onClose={() => setIsEditOrgOpen(false)} title="Editar Organización">
        <form onSubmit={handleEditOrg} className="space-y-4">
          <div>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Nombre de la Organización</label>
            <Input required value={editOrgData.name} onChange={e => setEditOrgData({...editOrgData, name: e.target.value})} />
          </div>
          <div className="pt-2">
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Plan Asignado</label>
            <select
              className="w-full h-11 bg-surface-base border border-border-subtle rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all"
              value={editOrgData.active_plan_id}
              onChange={e => setEditOrgData({...editOrgData, active_plan_id: e.target.value})}
            >
              <option value="">-- Sin plan --</option>
              {plans.map(p => (
                <option key={p.id} value={p.id}>{p.name} (${p.price}/mes)</option>
              ))}
            </select>
          </div>

          <div className="pt-2 border-t border-border-subtle mt-2">
            <h3 className="text-sm font-bold text-text-secondary mb-3 uppercase tracking-wider">Moneda</h3>
            <label className="block text-[13px] font-bold text-text-secondary mb-1.5 uppercase tracking-wider">Moneda de la Organización</label>
            <select
              className="w-full h-11 bg-surface-base border border-border-subtle rounded-xl px-4 text-sm text-text-primary focus:outline-none focus:border-brand-primary/50 focus:ring-1 focus:ring-brand-primary/50 transition-all"
              required
              value={editOrgData.currency}
              onChange={e => setEditOrgData({...editOrgData, currency: e.target.value})}
            >
              <option value="ARS">ARS - Pesos Argentinos</option>
              <option value="MXN">MXN - Pesos Mexicanos</option>
              <option value="COP">COP - Pesos Colombianos</option>
              <option value="CLP">CLP - Pesos Chilenos</option>
              <option value="USD">USD - Dólares Estadounidenses</option>
              <option value="EUR">EUR - Euros</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsEditOrgOpen(false)}>Cancelar</Button>
            <Button type="submit" variant="primary" disabled={creating}>{creating ? 'Guardando...' : 'Guardar Cambios'}</Button>
          </div>
        </form>
      </Dialog>

      {/* Suspend Confirmation Dialog */}
      <Dialog isOpen={isSuspendOrgOpen} onClose={() => setIsSuspendOrgOpen(false)} title={selectedOrg?.status === 'suspended' ? 'Activar Organización' : 'Suspender Organización'}>
        <div className="space-y-4">
          <p className="text-text-secondary">
            {selectedOrg?.status === 'suspended' 
              ? `¿Estás seguro que deseas reactivar la organización "${selectedOrg?.name}"? Sus usuarios podrán volver a acceder al sistema.`
              : `¿Estás seguro que deseas suspender la organización "${selectedOrg?.name}"? Perderán el acceso al panel y los eventos públicos dejarán de funcionar temporalmente.`}
          </p>
          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsSuspendOrgOpen(false)}>Cancelar</Button>
            <Button type="button" variant="primary" className={selectedOrg?.status === 'suspended' ? 'bg-semantic-success text-white' : 'bg-semantic-warning text-white'} disabled={creating} onClick={handleSuspendOrg}>
              {creating ? 'Procesando...' : (selectedOrg?.status === 'suspended' ? 'Sí, Activar' : 'Sí, Suspender')}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog isOpen={isDeleteOrgOpen} onClose={() => setIsDeleteOrgOpen(false)} title="Eliminar Organización">
        <div className="space-y-4">
          <p className="text-semantic-error font-bold">¡Atención! Esta acción es destructiva.</p>
          <p className="text-text-secondary">
            ¿Estás seguro que deseas eliminar la organización <strong>"{selectedOrg?.name}"</strong>? 
            Se realizará un soft-delete, pero el tenant ya no estará disponible en el sistema.
          </p>
          <div className="flex justify-end gap-3 mt-6">
            <Button type="button" variant="ghost" onClick={() => setIsDeleteOrgOpen(false)}>Cancelar</Button>
            <Button type="button" variant="primary" className="bg-semantic-error text-white" disabled={creating} onClick={handleDeleteOrg}>
              {creating ? 'Eliminando...' : 'Sí, Eliminar Definitivamente'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
