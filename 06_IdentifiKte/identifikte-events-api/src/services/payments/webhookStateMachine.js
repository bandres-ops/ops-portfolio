// Pure decisions only: no SQL, transactions, HTTP or QR side effects.
const getRefundState = ({ currentStatus, nextStatus, providerRefunds, expectedAmount }) => {
  const confirmedRefunds = providerRefunds.filter((refund) =>
    ['approved', 'processed', 'refunded', 'success'].includes(String(refund.status || '').toLowerCase())
  );
  const confirmedRefundTotal = confirmedRefunds.reduce(
    (sum, refund) => sum + (Number.isFinite(Number(refund.amount)) ? Number(refund.amount) : 0),
    0
  );
  const isPartialRefund =
    currentStatus === 'paid' && confirmedRefundTotal > 0 && confirmedRefundTotal < expectedAmount;
  const refundEvidenceUnknown =
    nextStatus === 'refunded' && currentStatus === 'paid' && confirmedRefundTotal <= 0;
  const isFullRefund = currentStatus === 'paid' && confirmedRefundTotal >= expectedAmount;
  return { confirmedRefundTotal, isPartialRefund, refundEvidenceUnknown, isFullRefund };
};
const resolveWebhookState = ({
  currentStatus,
  nextStatus,
  isFullRefund,
  isPartialRefund,
  refundEvidenceUnknown,
}) => {
  let resolvedStatus = currentStatus;
  const terminalStates = ['refunded', 'cancelled', 'charged_back'];
  if (terminalStates.includes(currentStatus) && !terminalStates.includes(nextStatus))
    return { ignoredReason: 'terminal_state_immutable', resolvedStatus };
  if (isFullRefund) {
    resolvedStatus = 'refunded';
  } else if (isPartialRefund || refundEvidenceUnknown) {
    // Do not revoke a paid ticket on a partial refund (or on a provider
    // status that cannot be reconciled to any refund amount).
    resolvedStatus = currentStatus;
  } else if (terminalStates.includes(nextStatus)) {
    // Regla 2: Terminal Destructivo. Cualquier reembolso o contracargo invalida todo inmediatamente.
    // Si el ticket era "paid", pasará a ser "refunded", "cancelled" o "charged_back".
    resolvedStatus = nextStatus;
  } else if (currentStatus === 'pending' && nextStatus === 'paid') {
    // Regla 3: Aprobación. Si no está en estado terminal, se aprueba el ticket.
    resolvedStatus = 'paid';
  } else if (nextStatus === 'pending' && currentStatus !== 'paid') {
    // Regla 4: Preservación. Ignora webhooks 'pending' retrasados si ya está 'paid'.
    resolvedStatus = 'pending';
  }
  return { resolvedStatus };
};
const classifyWebhookEvent = (eventType) => {
  const isChargeback = eventType.includes('chargeback');
  const isClaim = eventType.includes('claim');
  const isPayment = !isChargeback && !isClaim && eventType.includes('payment');
  return { isChargeback, isClaim, isPayment };
};
module.exports = { classifyWebhookEvent, getRefundState, resolveWebhookState };
