const CARD_STATUS_LABELS = Object.freeze({
  ISSUED: 'Emitido',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
});

const CREDENTIAL_STATUS_LABELS = Object.freeze({
  active: 'Activa',
  revoked: 'Revocada',
});

const CREDENTIAL_TYPE_LABELS = Object.freeze({
  physical: 'Carnet físico',
});

const CARD_HISTORY_LABELS = Object.freeze({
  ISSUED: 'Carnet emitido',
  REPLACED: 'Carnet reemitido',
  PRINTED: 'Carnet preparado para impresión',
  DELIVERED: 'Carnet entregado',
  CANCELLED: 'Carnet cancelado',
  CREDENTIAL_REVOKED: 'Credencial revocada',
});

export const cardStatusLabel = (status) => CARD_STATUS_LABELS[status] || 'Estado no disponible';
export const credentialStatusLabel = (status) => CREDENTIAL_STATUS_LABELS[status] || 'Estado no disponible';
export const credentialTypeLabel = (type) => CREDENTIAL_TYPE_LABELS[type] || 'Credencial';
export const cardHistoryLabel = (action, metadata = {}) => {
  if (action === 'PRINTED' && metadata?.stage === 'PDF_DOWNLOADED') return 'PDF descargado';
  if (action === 'PRINTED' && metadata?.stage === 'PHYSICALLY_PRINTED') return 'Impresión física confirmada';
  return CARD_HISTORY_LABELS[action] || 'Actualización del carnet';
};

const PAYMENT_STATUS_LABELS = Object.freeze({
  paid: 'Pagada',
  approved: 'Pagada',
  manual_approved: 'Aprobada manualmente',
  pending: 'Pendiente de pago',
  failed: 'Pago rechazado',
  rejected: 'Pago rechazado',
  refunded: 'Reembolsada',
  cancelled: 'Cancelada',
  canceled: 'Cancelada',
  charged_back: 'En disputa',
  chargeback: 'En disputa',
});

export const registrationPaymentLabel = (status) =>
  PAYMENT_STATUS_LABELS[String(status || '').toLowerCase()] || 'Estado de pago no disponible';

export const registrationAttendanceLabel = (checkedIn) => checkedIn ? 'Asistencia registrada' : 'Sin check-in registrado';
