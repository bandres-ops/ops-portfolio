import { useMemo, memo } from 'react';
import { Edit2, UserCheck, UserX } from 'lucide-react';
import { PERMISSION_METADATA, ROLE_LABELS, STATUS_LABELS } from './staffConstants';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';

export default function StaffTable({
  staffList,
  onEdit,
  onDeactivate,
  onReactivate,
  canUpdateStaff = false,
  canDeleteStaff = false,
}) {
  const showActions = Boolean(onEdit || onDeactivate || onReactivate);

  if (staffList.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-text-tertiary text-center">
        <p>No se encontraron miembros de staff asignados a este evento.</p>
      </div>
    );
  }

  return (
    <div className="p-0 overflow-x-auto min-h-[400px]">
      <table className="w-full text-sm text-left text-text-secondary">
        <thead className="text-xs text-text-tertiary uppercase bg-surface-elevated border-b border-border-default">
          <tr>
            <th className="px-6 py-4 font-medium">Miembro</th>
            <th className="px-6 py-4 font-medium">Rol</th>
            <th className="px-6 py-4 font-medium">Estado</th>
            <th className="px-6 py-4 font-medium hidden md:table-cell">Permisos</th>
            {showActions && <th className="px-6 py-4 font-medium text-right">Acciones</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle bg-surface-base">
          {staffList.map((staff) => (
            <StaffRow
              key={staff.id}
              staff={staff}
              onEdit={onEdit}
              onDeactivate={onDeactivate}
              onReactivate={onReactivate}
              showActions={showActions}
              canUpdateStaff={canUpdateStaff}
              canDeleteStaff={canDeleteStaff}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const StaffRow = memo(function StaffRow({ staff, onEdit, onDeactivate, onReactivate, showActions, canUpdateStaff, canDeleteStaff }) {
  const roleData = ROLE_LABELS[staff.role] || { label: staff.role };
  const isCoordinator = staff.role === 'coordinator';
  const isLead = staff.role === 'lead';
  
  const statusData = STATUS_LABELS[staff.status] || { label: staff.status };
  const isActive = staff.status === 'active';

  const activePermissions = useMemo(() => {
    return Object.entries(staff.permissions || {})
      .filter(([, v]) => v === true)
      .map(([key]) => {
        const meta = PERMISSION_METADATA.find((p) => p.key === key);
        return meta ? meta.label : key;
      });
  }, [staff.permissions]);

  const isAllAccess = activePermissions.length === PERMISSION_METADATA.length;

  return (
    <tr className="hover:bg-surface-overlay transition-colors duration-instant group">
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-brand-primary to-brand-accent text-white flex items-center justify-center font-bold text-sm shrink-0">
            {staff.full_name?.[0]?.toUpperCase() || '?'}
          </div>
          <div>
            <div className="font-medium text-text-primary">{staff.full_name}</div>
            <div className="font-mono text-xs text-text-secondary">{staff.email}</div>
          </div>
        </div>
      </td>

      <td className="px-6 py-4">
        <Badge variant={isCoordinator ? 'warning' : isLead ? 'primary' : 'success'}>
          {roleData.label}
        </Badge>
      </td>

      <td className="px-6 py-4">
        <Badge variant={isActive ? 'success' : 'default'}>
          {statusData.label}
        </Badge>
      </td>

      <td className="px-6 py-4 hidden md:table-cell">
        <div className="flex flex-wrap gap-1 max-w-[300px]">
          {activePermissions.length === 0 ? (
            <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-surface-overlay text-text-tertiary border border-border-default">
              Sin permisos
            </span>
          ) : isAllAccess ? (
            <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300">
              Acceso Total
            </span>
          ) : (
            activePermissions.map((perm) => (
              <span key={perm} className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-surface-base text-text-secondary border border-border-light whitespace-nowrap">
                {perm}
              </span>
            ))
          )}
        </div>
      </td>

      {showActions && (
        <td className="px-6 py-4 text-right">
          <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-fast">
            {canUpdateStaff && onEdit && (
              <Button
                id={`btn-edit-staff-${staff.id}`}
                variant="ghost"
                size="compact"
                title="Editar rol y permisos"
                onClick={() => onEdit(staff)}
              >
                <Edit2 size={15} />
              </Button>
            )}

            {isActive ? (
              canDeleteStaff && onDeactivate ? (
                <Button
                  id={`btn-deactivate-staff-${staff.id}`}
                  variant="ghost"
                  size="compact"
                  className="text-semantic-error hover:bg-semantic-error/10"
                  title="Desactivar acceso"
                  onClick={() => onDeactivate(staff)}
                >
                  <UserX size={15} />
                </Button>
              ) : null
            ) : (
              canUpdateStaff && onReactivate ? (
                <Button
                  id={`btn-reactivate-staff-${staff.id}`}
                  variant="ghost"
                  size="compact"
                  className="text-semantic-success hover:bg-semantic-success/10"
                  title="Reactivar acceso"
                  onClick={() => onReactivate(staff)}
                >
                  <UserCheck size={15} />
                </Button>
              ) : null
            )}
          </div>
        </td>
      )}
    </tr>
  );
});
