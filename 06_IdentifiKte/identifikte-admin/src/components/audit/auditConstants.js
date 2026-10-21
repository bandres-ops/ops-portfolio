export const ACTION_LABELS = {
  login: 'Inicio de sesión',
  logout: 'Cierre de sesión',
  create_event: 'Crear evento',
  edit_event: 'Editar evento',
  archive_event: 'Archivar evento',
  create_staff: 'Crear staff',
  edit_staff: 'Editar staff',
  hard_delete_staff: 'Eliminar staff definitivamente',
  deactivate_staff: 'Desactivar staff',
  mark_paid: 'Marcar pago',
  checkin_qr: 'Check-in QR',
  reveal_medical_info: 'Ver info médica',
  reset_staff_password: 'Reset contraseña',
  change_plan: 'Cambio de plan',
  create_admin: 'Crear administrador',
  edit_admin: 'Editar administrador',
  toggle_admin_status: 'Cambiar estado de administrador',
  create_organization: 'Crear organización',
  edit_organization: 'Editar organización',
  toggle_organization_status: 'Cambiar estado de organización',
  delete_organization: 'Eliminar organización',
  create_owner: 'Crear propietario',
  superadmin_admin_account_action: 'Acción sobre cuenta',
  superadmin_open_event_operation: 'Acceso de soporte',
  activate_emergency_control: 'Activar control de emergencia',
  revoke_emergency_control: 'Revocar control de emergencia',
  update_registration_email: 'Actualizar correo de inscripción',
  reject_registration: 'Rechazar inscripción',
  route_created: 'Crear recorrido',
  UPDATE_ONBOARDING: 'Actualizar Onboarding',
  EDIT_EVENT: 'Editar Evento',
};

export const ENTITY_LABELS = {
  auth: 'Autenticación',
  event: 'Evento',
  staff: 'Staff',
  registration: 'Inscripción',
  organization: 'Organización',
  admin: 'Administrador',
  subscription: 'Suscripción',
  emergency_control: 'Control de emergencia',
  user: 'Usuario',
  payment: 'Pago',
};

export const getBadgeVariant = (action) => {
  const str = String(action).toLowerCase();
  if (['login', 'create_event', 'create_staff', 'mark_paid'].includes(str)) return 'success';
  if (['logout', 'archive_event', 'deactivate_staff', 'reset_staff_password', 'reveal_medical_info'].includes(str)) return 'warning';
  if (['checkin_qr'].includes(str)) return 'primary';
  return 'default';
};

export const getActionLabel = (action) => {
  if (!action) return '—';
  return ACTION_LABELS[action] || ACTION_LABELS[action.toLowerCase()] || 'Acción registrada';
};

export const getEntityLabel = (entity) => {
  if (!entity) return '—';
  return ENTITY_LABELS[entity] || ENTITY_LABELS[entity.toLowerCase()] || 'Recurso';
};

const AUDIT_STATUS_LABELS = {
  paid: 'Pagado', approved: 'Aprobado', manual_approved: 'Aprobado manualmente',
  pending: 'Pendiente', failed: 'Fallido', refunded: 'Reembolsado',
  cancelled: 'Cancelado', charged_back: 'Contracargo', chargeback: 'Contracargo',
  active: 'Activo', inactive: 'Inactivo', draft: 'Borrador', finished: 'Finalizado',
  archived: 'Archivado', issued: 'Emitido', delivered: 'Entregado', revoked: 'Revocado',
};
export const auditStatusLabel = (value) => AUDIT_STATUS_LABELS[String(value || '').toLowerCase()] || 'Estado no identificado';

import { LogIn, LogOut, Plus, Edit, Archive, UserPlus, UserMinus, DollarSign, QrCode, Stethoscope, Key, Activity } from 'lucide-react';

export const getActionIcon = (action) => {
  const str = String(action).toLowerCase();
  switch (str) {
    case 'login': return LogIn;
    case 'logout': return LogOut;
    case 'create_event': return Plus;
    case 'edit_event': return Edit;
    case 'archive_event': return Archive;
    case 'create_staff': return UserPlus;
    case 'edit_staff': return Edit;
    case 'deactivate_staff': return UserMinus;
    case 'mark_paid': return DollarSign;
    case 'checkin_qr': return QrCode;
    case 'reveal_medical_info': return Stethoscope;
    case 'reset_staff_password': return Key;
    default: return Activity;
  }
};

export const detailsSummary = (details) => {
  if (!details || typeof details !== 'object') return '—';

  const summaries = [];
  const status = details.next_payment_status || details.next_status || details.status;
  const reason = details.reason || details.motive || details.manual_reason || details.cancel_reason;
  const count = details.count ?? details.total ?? details.records_count;

  if (status) summaries.push(`Estado: ${auditStatusLabel(status)}`);
  if (details.amount != null) summaries.push(`Monto: $${Number(details.amount).toLocaleString('es-AR')}`);
  if (details.method) summaries.push(`Vía: ${details.method}`);
  if (details.checkin_method) summaries.push(`Vía: ${details.checkin_method}`);
  if (reason) summaries.push(`Motivo: ${reason}`);
  if (count != null) summaries.push(`${Number(count).toLocaleString('es-AR')} registros`);
  if (Array.isArray(details.changed_fields) && details.changed_fields.length) {
    summaries.push(`${details.changed_fields.length} ${details.changed_fields.length === 1 ? 'campo modificado' : 'campos modificados'}`);
  }

  return summaries.length > 0 ? summaries.slice(0, 2).join(' · ') : 'Acción registrada correctamente';
};

export const auditActionExplanation = (action, details = {}) => {
  const normalized = String(action || '').trim().toLowerCase().replaceAll(' ', '_');
  const explanations = {
    hard_delete_staff: 'Se eliminó definitivamente una cuenta de staff del evento.',
    create_staff: 'Se creó una nueva cuenta de staff para la operación.',
    edit_staff: 'Se actualizaron los datos o permisos de una cuenta de staff.',
    reject_registration: 'Se rechazó una inscripción y se actualizó su estado.',
    change_plan: 'Se modificó el plan comercial asignado a la organización.',
    superadmin_open_event_operation: 'Un superadmin abrió la operación del evento en modo soporte.',
    activate_emergency_control: 'Se activó un control de contingencia de la plataforma.',
    revoke_emergency_control: 'Se desactivó un control de contingencia de la plataforma.',
    reset_staff_password: 'Se inició un restablecimiento de contraseña para una cuenta de staff.',
  };
  if (normalized === 'superadmin_admin_account_action' && details.action) {
    return `Se ejecutó la acción “${String(details.action).replaceAll('_', ' ')}” sobre una cuenta administrativa.`;
  }
  return explanations[normalized] || `Se registró la acción “${getActionLabel(action)}” sobre el recurso indicado.`;
};
