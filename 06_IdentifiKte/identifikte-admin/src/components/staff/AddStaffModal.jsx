import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import PermissionsGrid from './PermissionsGrid';
import { DEFAULT_ROLE_PERMISSIONS, ROLE_OPTIONS } from './staffConstants';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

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
      const msg = err.response?.data?.error?.message || 'No se pudo agregar al staff. Revisá los datos.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog 
      isOpen={true} 
      onClose={() => !loading && onClose()} 
      title="Agregar Staff"
      description="Asigná accesos y credenciales para el nuevo miembro."
      className="max-w-3xl"
    >
      {submitError && (
        <div className="flex items-center gap-2 p-3 mb-4 text-sm text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-md">
          <AlertCircle size={16} className="shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6 mt-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="add-staff-fullname" className="text-sm font-medium text-text-primary">Nombre Completo</label>
            <Input
              id="add-staff-fullname"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setErrors((c) => ({ ...c, fullName: undefined }));
              }}
              placeholder="Ej. María García"
              disabled={loading}
              error={!!errors.fullName}
              autoFocus
            />
            {errors.fullName && <span className="text-xs text-semantic-error">{errors.fullName}</span>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="add-staff-email" className="text-sm font-medium text-text-primary">Correo Electrónico</label>
            <Input
              id="add-staff-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((c) => ({ ...c, email: undefined }));
              }}
              placeholder="maria@ejemplo.com"
              disabled={loading}
              error={!!errors.email}
            />
            {errors.email && <span className="text-xs text-semantic-error">{errors.email}</span>}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="add-staff-role" className="text-sm font-medium text-text-primary">Rol del Evento</label>
          <select
            id="add-staff-role"
            className="w-full h-10 px-3 py-2 text-sm bg-surface-base border border-border-default rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary"
            value={role}
            onChange={handleRoleChange}
            disabled={loading}
          >
            {ROLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        <PermissionsGrid
          permissions={permissions}
          onChange={handlePermissionToggle}
          disabled={loading}
        />

        <div className="pt-6 flex justify-end gap-3 border-t border-border-subtle">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" isLoading={loading}>
            Agregar Staff
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
