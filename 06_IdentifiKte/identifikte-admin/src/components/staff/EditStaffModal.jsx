import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import PermissionsGrid from './PermissionsGrid';
import { DEFAULT_ROLE_PERMISSIONS, ROLE_OPTIONS, STATUS_OPTIONS } from './staffConstants';
import { Dialog } from '../../components/ui/Dialog';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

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
      const msg = err.response?.data?.error?.message || 'No se pudo actualizar el staff.';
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
      title="Editar Staff"
      description={`Modificá el acceso de ${staff.full_name}.`}
      className="max-w-3xl"
    >
      {submitError && (
        <div className="flex items-center gap-2 p-3 mb-4 text-sm text-semantic-error bg-semantic-error/10 border border-semantic-error/20 rounded-md">
          <AlertCircle size={16} className="shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6 mt-4">
        {/* Campos de solo lectura */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-text-primary">Nombre Completo</label>
            <Input value={staff.full_name} disabled readOnly />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-text-primary">Correo Electrónico</label>
            <Input value={staff.email} disabled readOnly />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="edit-staff-role" className="text-sm font-medium text-text-primary">Rol del Evento</label>
            <select
              id="edit-staff-role"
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

          <div className="space-y-1.5">
            <label htmlFor="edit-staff-status" className="text-sm font-medium text-text-primary">Estado del Acceso</label>
            <select
              id="edit-staff-status"
              className="w-full h-10 px-3 py-2 text-sm bg-surface-base border border-border-default rounded-md focus:outline-none focus:ring-2 focus:ring-brand-primary"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              disabled={loading}
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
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
            Guardar Cambios
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
