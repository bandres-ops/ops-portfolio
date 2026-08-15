export const ACTION_LABELS = {
  login: 'Inicio de sesión',
  logout: 'Cierre de sesión',
  create_event: 'Crear evento',
  edit_event: 'Editar evento',
  archive_event: 'Archivar evento',
  create_staff: 'Crear staff',
  edit_staff: 'Editar staff',
  deactivate_staff: 'Desactivar staff',
  mark_paid: 'Marcar pago',
  checkin_qr: 'Check-in QR',
  reveal_medical_info: 'Ver info médica',
  reset_staff_password: 'Reset contraseña',
  UPDATE_ONBOARDING: 'Actualizar Onboarding',
  EDIT_EVENT: 'Editar Evento',
};

export const ENTITY_LABELS = {
  auth: 'Autenticación',
  event: 'Evento',
  staff: 'Staff',
  registration: 'Inscripción',
  organization: 'Organización'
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
  return ACTION_LABELS[action] || ACTION_LABELS[action.toLowerCase()] || action;
};

export const getEntityLabel = (entity) => {
  if (!entity) return '—';
  return ENTITY_LABELS[entity] || ENTITY_LABELS[entity.toLowerCase()] || entity;
};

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
  
  if (details.next_payment_status) summaries.push(`Estado: ${details.next_payment_status === 'paid' ? 'Aprobado' : details.next_payment_status}`);
  if (details.amount) summaries.push(`Monto: $${details.amount}`);
  if (details.method) summaries.push(`Vía: ${details.method}`);
  if (details.status) summaries.push(`Estado: ${details.status}`);
  if (details.checkin_method) summaries.push(`Vía: ${details.checkin_method}`);
  
  if (summaries.length > 0) return summaries.join(' · ');
  
  const values = Object.values(details)
    .filter(val => typeof val === 'string' || typeof val === 'number')
    .filter(val => String(val).length < 25);
    
  if (values.length > 0) return values.slice(0, 2).join(' · ');
  
  return 'Ver registro completo';
};
