import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Search, AlertCircle, Download } from 'lucide-react';

import Sidebar from '../components/Sidebar';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import { hasPermission } from '../utils/access';

// ── Componentes de Staff ──────────────────────────────────────────────────────
import { useStaff } from '../components/staff/useStaff';
import StaffTable from '../components/staff/StaffTable';
import AddStaffModal from '../components/staff/AddStaffModal';
import EditStaffModal from '../components/staff/EditStaffModal';
import ConfirmDialog from '../components/staff/ConfirmDialog';

// ── Estilos ───────────────────────────────────────────────────────────────────
import '../components/staff/staff.css';

export default function StaffManagementPage() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const canReadStaff = hasPermission(user?.permissions, 'staff.read');
  const canCreateStaff = hasPermission(user?.permissions, 'staff.create');
  const canUpdateStaff = hasPermission(user?.permissions, 'staff.update');
  const canDeleteStaff = hasPermission(user?.permissions, 'staff.delete');
  const canExportStaff = canReadStaff;

  // ── Estado del hook de datos ──────────────────────────────────────────────
  const {
    staffList,
    loading,
    error,
    createStaff,
    updateStaff,
    deactivateStaff,
    reactivateStaff,
  } = useStaff(eventId);

  // ── Estado de UI ──────────────────────────────────────────────────────────
  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);   // staff object | null
  const [deactivateTarget, setDeactivateTarget] = useState(null); // staff object | null
  const [deactivating, setDeactivating] = useState(false);
  const [exporting, setExporting] = useState(false);

  // ── Filtrado local ────────────────────────────────────────────────────────
  const filteredStaff = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return staffList;
    return staffList.filter(
      (s) =>
        s.full_name.toLowerCase().includes(term) ||
        s.email.toLowerCase().includes(term)
    );
  }, [staffList, search]);

  // ── Handlers de desactivar / reactivar ───────────────────────────────────
  const handleConfirmDeactivate = async () => {
    if (!deactivateTarget) return;
    setDeactivating(true);
    try {
      await deactivateStaff(deactivateTarget.id);
      toast.success(`"${deactivateTarget.full_name}" fue desactivado.`);
      setDeactivateTarget(null);
    } catch (err) {
      toast.error(
        err.response?.data?.error?.message || 'Error al desactivar el staff.'
      );
    } finally {
      setDeactivating(false);
    }
  };

  const handleReactivate = async (staff) => {
    try {
      await reactivateStaff(staff.id);
      toast.success(`"${staff.full_name}" fue reactivado.`);
    } catch (err) {
      toast.error(
        err.response?.data?.error?.message || 'Error al reactivar el staff.'
      );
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

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="layout">
      <Sidebar eventId={eventId} />

      <main className="main-content">
        {/* Encabezado */}
        <div className="page-header">
          <div>
            <h1 className="page-title">Gestión de Staff</h1>
            <p className="page-subtitle">
              Roles, permisos granulares y control de accesos del evento.
            </p>
          </div>
          <div className="report-export-actions">
            {canCreateStaff && (
              <button
                id="btn-add-staff"
                className="btn-primary"
                onClick={() => setIsAddOpen(true)}
              >
                <Plus size={15} />
                Agregar Staff
              </button>
            )}
            {canExportStaff && (
              <>
                <button className="btn-secondary" onClick={() => handleExport('csv')} disabled={exporting}>
                  <Download size={15} />
                  Staff CSV
                </button>
                <button className="btn-secondary" onClick={() => handleExport('xlsx')} disabled={exporting}>
                  <Download size={15} />
                  Staff XLSX
                </button>
              </>
            )}
          </div>
        </div>

        {/* Error de carga */}
        {error && (
          <div className="modal-error" style={{ marginBottom: 24 }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Tabla */}
        <div className="table-container">
          {/* Barra de búsqueda */}
          <div className="table-toolbar">
            <div className="search-box">
              <Search size={15} className="search-icon" />
              <input
                id="search-staff"
                type="text"
                placeholder="Buscar por nombre o email..."
                className="input-field search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            {/* Contador */}
            {!loading && (
              <span
                style={{
                  fontSize: '13px',
                  color: 'var(--color-text-secondary)',
                  whiteSpace: 'nowrap',
                }}
              >
                {filteredStaff.length}{' '}
                {filteredStaff.length === 1 ? 'miembro' : 'miembros'}
              </span>
            )}
          </div>

          {loading ? (
            <div className="loading-state">Cargando lista de staff...</div>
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
      </main>

      {/* ── Modales ─────────────────────────────────────────────────────────── */}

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
