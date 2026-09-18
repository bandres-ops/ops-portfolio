import { useMemo, useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Search, Download, FileText, FileSpreadsheet, Users, ShieldAlert, CheckCircle2, UserX } from 'lucide-react';

import { Sidebar } from '../components/layout/Sidebar';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { hasPermission } from '../utils/access';

import { useStaff } from '../components/staff/useStaff';
import { useOnboarding } from '../context/OnboardingContext';
import StaffTable from '../components/staff/StaffTable';
import StaffModal from '../components/staff/StaffModal';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import PageErrorBanner from '../components/PageErrorBanner';

import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { PageLoader } from '../components/ui/PageLoader';
import { PageHeader } from '../components/ui/PageHeader';
import { ROLE_OPTIONS, STATUS_OPTIONS } from '../components/staff/staffConstants';

export default function StaffManagementPage() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const { isActive, currentStep, markStepComplete, nextStep } = useOnboarding() || {};
  const toast = useToast();
  
  const canReadStaff = hasPermission(user?.permissions, 'staff.read');
  const canCreateStaff = hasPermission(user?.permissions, 'staff.create');
  const canUpdateStaff = hasPermission(user?.permissions, 'staff.update');
  const canDeleteStaff = hasPermission(user?.permissions, 'staff.delete');
  const canExportStaff = canReadStaff;

  const {
    staffList,
    loading,
    error,
    createStaff,
    updateStaff,
    deactivateStaff,
    reactivateStaff,
    resetStaffPassword,
    deleteStaffPermanently,
  } = useStaff(eventId);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [deactivating, setDeactivating] = useState(false);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState(null);
  const [permanentDeleting, setPermanentDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const handleOpenAddStaff = () => setIsAddOpen(true);
    window.addEventListener('open-add-staff', handleOpenAddStaff);
    return () => window.removeEventListener('open-add-staff', handleOpenAddStaff);
  }, []);

  const handleAddSubmit = async (data) => {
    const res = await createStaff(data);
    if (isActive && currentStep === 6 && markStepComplete && nextStep) {
      await markStepComplete(6);
      await nextStep();
    }
    return res;
  };

  const filteredStaff = useMemo(() => {
    let result = staffList;
    
    if (search.trim()) {
      const term = search.trim().toLowerCase();
      result = result.filter(
        (s) =>
          s.full_name.toLowerCase().includes(term) ||
          s.email.toLowerCase().includes(term)
      );
    }
    
    if (roleFilter !== 'all') {
      result = result.filter(s => s.role === roleFilter);
    }
    
    if (statusFilter !== 'all') {
      result = result.filter(s => s.status === statusFilter);
    }
    
    return result;
  }, [staffList, search, roleFilter, statusFilter]);

  // Metrics calculation
  const totalStaff = staffList.length;
  const activeStaff = staffList.filter(s => s.status === 'active').length;
  const inactiveStaff = staffList.filter(s => s.status === 'inactive' || s.status === 'suspended').length;
  const pendingInvitations = staffList.filter(s => s.status === 'pending').length;

  const handleConfirmDeactivate = async () => {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await deactivateStaff(deactivateTarget.id);
      toast.success(`"${deactivateTarget.full_name}" fue desactivado.`);
      setDeactivateTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al desactivar el staff.');
    } finally {
      setDeactivating(false);
    }
  };

  const handleReactivate = async (staff) => {
    try {
      await reactivateStaff(staff.id);
      toast.success(`"${staff.full_name}" fue reactivado.`);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al reactivar el staff.');
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permanentDeleteTarget) return;
    setPermanentDeleting(true);
    try {
      await deleteStaffPermanently(permanentDeleteTarget.id);
      toast.success(`"${permanentDeleteTarget.full_name}" fue eliminado del equipo.`);
      setPermanentDeleteTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al eliminar el miembro.');
    } finally {
      setPermanentDeleting(false);
    }
  };

  const handleExport = async (format) => {
    setExporting(true);
    try {
      const response = await api.get(`/api/events/${eventId}/exports/staff`, {
        params: { page: 1, limit: 100, search: search || undefined, format },
        responseType: 'blob',
      });
      downloadResponseFile(response, `staff-${eventId}.${format}`);
      toast.success('Exportación de staff generada.');
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.error?.message || 'No se pudo exportar el staff.');
    } finally {
      setExporting(false);
    }
  };
  
  const clearFilters = () => {
    setSearch('');
    setRoleFilter('all');
    setStatusFilter('all');
  };
  
  const hasActiveFilters = search || roleFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />

      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto relative z-10 custom-scrollbar flex flex-col">
        <PageHeader
          title="Gestión de Staff"
          subtitle="Administra tu equipo, asigna roles específicos y controla sus permisos dentro del evento."
          actions={
            <div className="flex items-center gap-3">
              {canExportStaff && (
                <DropdownMenu
                  trigger={
                    <Button variant="outline" leftIcon={<Download size={16} />} disabled={exporting}>
                      Exportar
                    </Button>
                  }
                  align="right"
                >
                  <DropdownItem icon={<FileText size={14} />} onClick={() => handleExport('csv')}>Exportar a CSV</DropdownItem>
                  <DropdownItem icon={<FileSpreadsheet size={14} />} onClick={() => handleExport('xlsx')}>Exportar a XLSX</DropdownItem>
                </DropdownMenu>
              )}
              {canCreateStaff && (
                <Button
                  id="btn-add-staff"
                  variant="primary"
                  leftIcon={<Plus size={16} />}
                  onClick={() => setIsAddOpen(true)}
                  className="px-6 shadow-brand-glow"
                >
                  Agregar Staff
                </Button>
              )}
            </div>
          }
        />

        {error && <PageErrorBanner message={error} />}

        {loading && staffList.length === 0 ? (
          <PageLoader />
        ) : (
          <div className="space-y-6 max-w-7xl mx-auto w-full">
            
            {/* Resumen Superior */}
            {staffList.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-surface border border-border rounded-xl p-4 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                    <Users size={20} />
                  </div>
                  <div>
                    <p className="text-xs text-text-muted font-bold uppercase tracking-wider">Total</p>
                    <p className="text-2xl font-bold text-text-primary">{totalStaff}</p>
                  </div>
                </div>
                <div className="bg-surface border border-border rounded-xl p-4 flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-semantic-success/10 text-success flex items-center justify-center shrink-0">
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <p className="text-xs text-text-muted font-bold uppercase tracking-wider">Activos</p>
                    <p className="text-2xl font-bold text-text-primary">{activeStaff}</p>
                  </div>
                </div>
                {pendingInvitations > 0 && (
                  <div className="bg-surface border border-border rounded-xl p-4 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-warning/10 text-warning flex items-center justify-center shrink-0">
                      <ShieldAlert size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-text-muted font-bold uppercase tracking-wider">Pendientes</p>
                      <p className="text-2xl font-bold text-text-primary">{pendingInvitations}</p>
                    </div>
                  </div>
                )}
                {inactiveStaff > 0 && (
                  <div className="bg-surface border border-border rounded-xl p-4 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-danger/10 text-danger flex items-center justify-center shrink-0">
                      <UserX size={20} />
                    </div>
                    <div>
                      <p className="text-xs text-text-muted font-bold uppercase tracking-wider">Inactivos</p>
                      <p className="text-2xl font-bold text-text-primary">{inactiveStaff}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Barra de Herramientas */}
            {staffList.length > 0 && (
              <div className="bg-surface border border-border rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-4 justify-between">
                <div className="relative flex-1 max-w-md">
                  <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                  <input
                    type="text"
                    placeholder="Buscar por nombre o correo..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 bg-input-background border border-border rounded-lg text-sm focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary text-text-primary"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <select 
                    value={roleFilter}
                    onChange={e => setRoleFilter(e.target.value)}
                    className="px-3 py-2 bg-input-background border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-brand-primary"
                  >
                    <option value="all">Todos los roles</option>
                    {ROLE_OPTIONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                  
                  <select 
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="px-3 py-2 bg-input-background border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-brand-primary"
                  >
                    <option value="all">Todos los estados</option>
                    {STATUS_OPTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                  
                  {hasActiveFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters} className="text-text-muted hover:text-text-primary">
                      Limpiar
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* Content Area */}
            <div className="bg-surface border border-border rounded-xl overflow-hidden flex flex-col">
              <StaffTable
                staffList={filteredStaff}
                loading={loading}
                hasActiveFilters={hasActiveFilters}
                onClearFilters={clearFilters}
                onAddStaff={() => setIsAddOpen(true)}
                onEdit={canUpdateStaff ? (staff) => setEditTarget(staff) : undefined}
                onDeactivate={canDeleteStaff ? (staff) => setDeactivateTarget(staff) : undefined}
                onReactivate={canUpdateStaff ? handleReactivate : undefined}
                onPermanentDelete={canDeleteStaff ? (staff) => setPermanentDeleteTarget(staff) : undefined}
                canUpdateStaff={canUpdateStaff}
                canDeleteStaff={canDeleteStaff}
              />
            </div>
          </div>
        )}
      </main>

      <StaffModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddSubmit}
        isEdit={false}
      />

      <StaffModal
        isOpen={!!editTarget}
        onClose={() => setEditTarget(null)}
        onSubmit={(payload) => updateStaff(editTarget.id, payload)}
        onResetPassword={resetStaffPassword}
        initialData={editTarget}
        isEdit={true}
      />

      {deactivateTarget && (
        <ConfirmDialog
          title="Desactivar acceso"
          description={`¿Estás seguro que querés desactivar a ${deactivateTarget.full_name}? Perderá acceso inmediato al sistema y a la app de control de accesos de este evento.`}
          confirmText="Sí, desactivar acceso"
          confirmVariant="danger"
          loading={deactivating}
          onConfirm={handleConfirmDeactivate}
          onCancel={() => setDeactivateTarget(null)}
        />
      )}

      {permanentDeleteTarget && (
        <ConfirmDialog
          title="Eliminar miembro permanentemente"
          description={`¿Estás seguro que querés eliminar a ${permanentDeleteTarget.full_name} del equipo? Esta acción es irreversible: se borrarán todos sus datos de acceso y no podrá ser recuperado.`}
          confirmText="Sí, eliminar permanentemente"
          confirmVariant="danger"
          loading={permanentDeleting}
          onConfirm={handleConfirmPermanentDelete}
          onCancel={() => setPermanentDeleteTarget(null)}
        />
      )}
    </div>
  );
}
