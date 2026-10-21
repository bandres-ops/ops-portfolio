const MOVEMENT_LABELS = {
  checkout_created: 'Pago iniciado',
  payment_approved: 'Cobro aprobado',
  manual_payment_approval: 'Cobro aprobado manualmente',
  refund: 'Reembolso',
  cancellation: 'Cancelación',
  chargeback: 'Contracargo',
};

export function financialMovementLabel(type) {
  return MOVEMENT_LABELS[String(type || '').toLowerCase()] || 'Movimiento registrado';
}
