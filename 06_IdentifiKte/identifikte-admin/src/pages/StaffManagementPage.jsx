import { useMemo, useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Search, Download, FileText, FileSpreadsheet } from 'lucide-react';

import { Sidebar } from '../components/layout/Sidebar';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { hasPermission } from '../utils/access';

import { useStaff } from '../components/staff/useStaff';
import { useOnboarding } from '../context/OnboardingContext';
import StaffTable from '../components/staff/StaffTable';
import AddStaffModal from '../components/staff/AddStaffModal';
import EditStaffModal from '../components/staff/EditStaffModal';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import PageErrorBanner from '../components/PageErrorBanner';

import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { DropdownMenu, DropdownItem } from '../components/ui/DropdownMenu';
import { PageLoader } from '../components/ui/PageLoader';
import { PageHeader } from '../components/ui/PageHeader';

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
  } = useStaff(eventId);

  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [deactivating, setDeactivating] = useState(false);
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
    const term = search.trim().toLowerCase();
    if (!term) return staffList;
    return staffList.filter(
      (s) =>
        s.full_name.toLowerCase().includes(term) ||
        s.email.toLowerCase().includes(term)
    );
  }, [staffList, search]);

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

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-header-background pointer-events-none z-0 border-b border-border" />
      <Sidebar eventId={eventId} />

      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        <PageHeader
          title="Gestión de Staff"
          subtitle="Roles, permisos granulares y control de accesos del equipo para este evento."
          actions={
            <div className="flex items-center gap-2">
              {canExportStaff && (
                <DropdownMenu
                  trigger={
                    <Button variant="outline" size="compact" leftIcon={<Download size={16} />} disabled={exporting}>
                      Exportar
                    </Button>
                  }
                  align="end"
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
                  data-tour="step-6"
                >
                  Agregar Staff
                </Button>
              )}
            </div>
          }
        />

        <PageErrorBanner message={error} className="mb-8" />

        <div className="bg-surface border border-border rounded-xl overflow-hidden mb-8">
          
          {/* Toolbar */}
          <div className="p-4 border-b border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface-elevated">
            <div className="w-full md:w-80">
              <Input
                id="search-staff"
                type="text"
                placeholder="Buscar por nombre o email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search size={16} />}
              />
            </div>
          </div>

          {/* Table */}
          <div className="bg-background min-h-[400px]">
            {loading ? (
              <PageLoader text="Cargando lista de staff..." />
            ) : (
              <StaffTable
                staffList={filteredStaff}
                onEdit={canUpdateStaff ? (staff) => setEditTarget(staff) : undefined}
                onDeactivate={canDeleteStaff ? (staff) => setDeactivateTarget(staff) : undefined}
                onReactivate={canUpdateStaff ? handleReactivate : undefined}
                canUpdateStaff={canUpdateStaff}
                canDeleteStaff={canDeleteStaff}
              />
            )}
          </div>
          
          {/* Pagination/Status */}
          {!loading && (
            <div className="px-5 py-3 border-t border-border bg-surface-elevated">
              <span className="text-xs text-text-secondary">
                Mostrando <span className="font-semibold text-text-primary">{filteredStaff.length}</span> miembros de staff
              </span>
            </div>
          )}
        </div>
      </main>

      {/* Modales */}
      {isAddOpen && (
        <AddStaffModal
          onClose={() => setIsAddOpen(false)}
          onSubmit={handleAddSubmit}
        />
      )}

      {editTarget && (
        <EditStaffModal
          staff={editTarget}
          onClose={() => setEditTarget(null)}
          onSubmit={updateStaff}
          onResetPassword={resetStaffPassword}
        />
      )}

      {deactivateTarget && (
        <ConfirmDialog
          title="Confirmar desactivación"
          message={`¿Estás seguro de que querés desactivar a "${deactivateTarget.full_name}"? Perderá acceso inmediato al evento.`}
          confirmLabel="Sí, desactivar"
          confirmVariant="primary"
          loading={deactivating}
          onConfirm={handleConfirmDeactivate}
          onClose={() => setDeactivateTarget(null)}
        />
      )}
    </div>
  );
}
