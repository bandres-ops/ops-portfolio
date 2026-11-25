const { isAuditFailure } = require('./isAuditFailure.js');
const getAuditAttentionReason = (row) => {
  const details = row.details || {};
  if (isAuditFailure(details)) return 'La acción no terminó correctamente y necesita seguimiento.';
  const action = String(row.action || '')
    .trim()
    .toLowerCase()
    .replaceAll(' ', '_');
  if (action === 'hard_delete_staff')
    return 'Eliminación irreversible de una cuenta de staff. Conviene confirmar que fue autorizada.';
  if (action === 'delete_organization')
    return 'Eliminación irreversible de una organización y sus datos asociados.';
  if (action === 'superadmin_open_event_operation')
    return 'Acceso de soporte a la operación de un evento. Debe tener una justificación válida.';
  if (action.includes('emergency_control'))
    return 'Cambio de un control de contingencia que puede afectar ventas u operaciones.';
  if (action === 'superadmin_admin_account_action') {
    const accountAction = String(details.action || '').toLowerCase();
    if (accountAction === 'suspend') return 'Suspensión de una cuenta administrativa.';
    if (accountAction === 'force_password_change')
      return 'Cambio de contraseña obligatorio aplicado por un superadmin.';
    if (accountAction === 'revoke_sessions')
      return 'Revocación de sesiones activas de una cuenta administrativa.';
  }
  return null;
};
module.exports = { getAuditAttentionReason };
