import { useState } from 'react';
import { X, Loader2, AlertCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import PermissionsGrid from './PermissionsGrid';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_OPTIONS,
  STATUS_OPTIONS,
} from './staffConstants';

/**
 * Modal para editar rol, permisos y estado de un miembro del staff.
 * Props:
 *   - staff: objeto del miembro a editar
 *   - onClose(): cierra el modal
 *   - onSubmit(staffId, payload): función async del hook useStaff
 */
export default function EditStaffModal({ staff, onClose, onSubmit }) {
  const toast = useToast();
  const [role, setRole] = useState(staff.role);
  const [permissions, setPermissions] = useState(staff.permissions || {});
  const [status, setStatus] = useState(staff.status);
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleRoleChange = (e) => {
    const r = e.target.value;
    setRole(r);
    setPermissions(DEFAULT_ROLE_PERMISSIONS[r] || {});
  };

  const handlePermissionToggle = (key) => {
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setLoading(true);
    try {
      await onSubmit(staff.id, { role, permissions, status });
      toast.success(`Cambios en "${staff.full_name}" guardados correctamente.`);
      onClose();
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        'No se pudo actualizar el staff.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="modal-overlay"
      onMouseDown={(e) => e.target === e.currentTarget && !loading && onClose()}
    >
      <div className="modal-card card staff-modal-card" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Editar Staff</h2>
            <p className="modal-subtitle">
              Modificá el acceso de <strong>{staff.full_name}</strong>.
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            disabled={loading}
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        {submitError && (
          <div className="modal-error">
            <AlertCircle size={16} />
            <span>{submitError}</span>
          </div>
        )}

        <form className="staff-form" onSubmit={handleSubmit} noValidate>
          {/* Campos de solo lectura */}
          <div className="form-row">
            <div className="form-group">
              <label>Nombre Completo</label>
              <input
                className="input-field"
                value={staff.full_name}
                disabled
                readOnly
              />
            </div>
            <div className="form-group">
              <label>Correo Electrónico</label>
              <input
                className="input-field"
                value={staff.email}
                disabled
                readOnly
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="edit-staff-role">Rol del Evento</label>
              <select
                id="edit-staff-role"
                className="input-field"
                value={role}
                onChange={handleRoleChange}
                disabled={loading}
              >
                {ROLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="edit-staff-status">Estado del Acceso</label>
              <select
                id="edit-staff-status"
                className="input-field"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                disabled={loading}
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <PermissionsGrid
            permissions={permissions}
            onChange={handlePermissionToggle}
            disabled={loading}
          />

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-primary modal-submit"
              disabled={loading}
            >
              {loading && (
                <Loader2 size={15} className="spinner" style={{ marginRight: 8 }} />
              )}
              {loading ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
