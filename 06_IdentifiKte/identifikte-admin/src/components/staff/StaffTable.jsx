import { useMemo } from 'react';
import { Edit2, UserCheck, UserX } from 'lucide-react';
import { PERMISSION_METADATA, ROLE_LABELS, STATUS_LABELS } from './staffConstants';

/**
 * Tabla de miembros de staff con acciones inline.
 * Props:
 *   - staffList: array de staff
 *   - onEdit(staff): abre modal de edicion
 *   - onDeactivate(staff): abre dialogo de confirmacion
 *   - onReactivate(staff): reactiva directamente
 */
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
      <div className="empty-state">
        No se encontraron miembros de staff asignados a este evento.
      </div>
    );
  }

  return (
    <div className="table-wrapper">
      <table className="data-table">
        <thead>
          <tr>
            <th>Miembro</th>
            <th>Rol</th>
            <th>Estado</th>
            <th>Permisos</th>
            {showActions && <th>Acciones</th>}
          </tr>
        </thead>
        <tbody>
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

function StaffRow({ staff, onEdit, onDeactivate, onReactivate, showActions, canUpdateStaff, canDeleteStaff }) {
  const roleBadge = ROLE_LABELS[staff.role] || { label: staff.role, className: 'badge-default' };
  const statusBadge = STATUS_LABELS[staff.status] || { label: staff.status, className: 'badge-default' };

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
    <tr className="table-row">
      <td>
        <div className="staff-cell-member">
          <div className="staff-avatar">{staff.full_name?.[0]?.toUpperCase() || '?'}</div>
          <div>
            <div className="td-name">{staff.full_name}</div>
            <div className="td-mono" style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
              {staff.email}
            </div>
          </div>
        </div>
      </td>

      <td>
        <span className={`badge ${roleBadge.className}`}>{roleBadge.label}</span>
      </td>

      <td>
        <span className={`badge ${statusBadge.className}`}>{statusBadge.label}</span>
      </td>

      <td>
        <div className="permissions-pills">
          {activePermissions.length === 0 ? (
            <span className="permission-pill">Sin permisos</span>
          ) : isAllAccess ? (
            <span className="permission-pill all-access">Acceso Total</span>
          ) : (
            activePermissions.map((perm) => (
              <span key={perm} className="permission-pill">
                {perm}
              </span>
            ))
          )}
        </div>
      </td>

      {showActions && (
        <td>
          <div className="row-actions">
            {canUpdateStaff && onEdit && (
              <button
                id={`btn-edit-staff-${staff.id}`}
                className="action-btn action-btn-primary"
                onClick={() => onEdit(staff)}
                title="Editar rol y permisos"
              >
                <Edit2 size={13} />
                Editar
              </button>
            )}

            {staff.status === 'active' ? (
              canDeleteStaff && onDeactivate ? (
                <button
                  id={`btn-deactivate-staff-${staff.id}`}
                  className="action-btn action-btn-danger"
                  onClick={() => onDeactivate(staff)}
                  title="Desactivar acceso"
                >
                  <UserX size={13} />
                  Desactivar
                </button>
              ) : null
            ) : (
              canUpdateStaff && onReactivate ? (
                <button
                  id={`btn-reactivate-staff-${staff.id}`}
                  className="action-btn action-btn-success"
                  onClick={() => onReactivate(staff)}
                  title="Reactivar acceso"
                >
                  <UserCheck size={13} />
                  Activar
                </button>
              ) : null
            )}
          </div>
        </td>
      )}
    </tr>
  );
}
