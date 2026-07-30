import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Search, AlertCircle, Download } from 'lucide-react';

import { Sidebar } from '../components/layout/Sidebar';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { hasPermission } from '../utils/access';

import { useStaff } from '../components/staff/useStaff';
import StaffTable from '../components/staff/StaffTable';
import AddStaffModal from '../components/staff/AddStaffModal';
import EditStaffModal from '../components/staff/EditStaffModal';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import PageErrorBanner from '../components/PageErrorBanner';

import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { Loader } from '../components/ui/Loader';
import { TableSkeleton } from '../components/ui/Skeleton';

export default function StaffManagementPage() {
  const { eventId } = useParams();
  const { user } = useAuth();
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
        params: {
          page: 1,
          limit: 100,
          search: search || undefined,
          format,
        },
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
    <div className="flex h-screen bg-surface-overlay page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />

      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Gestión de Staff</h1>
            <p className="text-text-secondary mt-1">
              Roles, permisos granulares y control de accesos del evento.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {canExportStaff && (
              <>
                <Button variant="secondary" onClick={() => handleExport('csv')} disabled={exporting}>
                  <Download size={16} className="mr-2" />
                  CSV
                </Button>
                <Button variant="secondary" onClick={() => handleExport('xlsx')} disabled={exporting}>
                  <Download size={16} className="mr-2" />
                  XLSX
                </Button>
              </>
            )}
            {canCreateStaff && (
              <Button
                id="btn-add-staff"
                variant="primary"
                leftIcon={<Plus size={16} />}
                onClick={() => setIsAddOpen(true)}
              >
                Agregar Staff
              </Button>
            )}
          </div>
        </div>

        <PageErrorBanner message={error} />

        <Card className="mb-6 p-4 bg-surface-elevated flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="w-full md:w-96">
            <Input
              id="search-staff"
              type="text"
              placeholder="Buscar por nombre o email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search size={16} />}
            />
          </div>
          {!loading && (
            <div className="text-sm font-medium text-text-secondary shrink-0">
              {filteredStaff.length} {filteredStaff.length === 1 ? 'miembro' : 'miembros'}
            </div>
          )}
        </Card>

        <Card className="flex flex-col">
          {loading ? (
            <div className="flex flex-col items-center justify-center h-64 text-text-tertiary">
              <Loader className="w-8 h-8 mb-4" />
              <p>Cargando lista de staff...</p>
            </div>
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
        </Card>
      </main>

      {/* Modales */}
      {isAddOpen && (
        <AddStaffModal
          onClose={() => setIsAddOpen(false)}
          onSubmit={createStaff}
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
          confirmVariant="danger"
          loading={deactivating}
          onConfirm={handleConfirmDeactivate}
          onClose={() => setDeactivateTarget(null)}
        />
      )}
    </div>
  );
}

