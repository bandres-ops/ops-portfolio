import { useState } from 'react';
import { X, Loader2, AlertCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import PermissionsGrid from './PermissionsGrid';
import {
  DEFAULT_ROLE_PERMISSIONS,
  ROLE_OPTIONS,
} from './staffConstants';

function validate({ fullName, email }) {
  const errs = {};
  if (!fullName.trim()) errs.fullName = 'El nombre completo es obligatorio.';
  if (!email.trim()) {
    errs.email = 'El correo electrónico es obligatorio.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errs.email = 'Debe ser un correo electrónico válido.';
  }
  return errs;
}

/**
 * Modal para agregar un nuevo miembro al staff del evento.
 * Props:
 *   - onClose(): cierra el modal
 *   - onSubmit(payload): función async del hook useStaff
 */
export default function AddStaffModal({ onClose, onSubmit }) {
  const toast = useToast();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('checker');
  const [permissions, setPermissions] = useState(DEFAULT_ROLE_PERMISSIONS.checker);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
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
    const errs = validate({ fullName, email });
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      await onSubmit({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        role,
        permissions,
      });
      toast.success(`Staff "${fullName.trim()}" agregado correctamente.`);
      onClose();
    } catch (err) {
      const msg =
        err.response?.data?.error?.message ||
        'No se pudo agregar al staff. Revisá los datos.';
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
            <h2 className="modal-title">Agregar Staff</h2>
            <p className="modal-subtitle">
              Asigná accesos y credenciales para el nuevo miembro.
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
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="add-staff-fullname">Nombre Completo</label>
              <input
                id="add-staff-fullname"
                className={`input-field ${errors.fullName ? 'input-error' : ''}`}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setErrors((c) => ({ ...c, fullName: undefined }));
                }}
                placeholder="Ej. María García"
                disabled={loading}
                autoFocus
              />
              {errors.fullName && (
                <span className="field-error">{errors.fullName}</span>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="add-staff-email">Correo Electrónico</label>
              <input
                id="add-staff-email"
                type="email"
                className={`input-field ${errors.email ? 'input-error' : ''}`}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors((c) => ({ ...c, email: undefined }));
                }}
                placeholder="maria@ejemplo.com"
                disabled={loading}
              />
              {errors.email && (
                <span className="field-error">{errors.email}</span>
              )}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="add-staff-role">Rol del Evento</label>
            <select
              id="add-staff-role"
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
              {loading ? 'Agregando...' : 'Agregar Staff'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
