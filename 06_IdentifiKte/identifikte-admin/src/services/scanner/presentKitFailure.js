export function presentKitFailure({ err, setKitEmailCode, showOverlay }) {
  if (err?.response?.data?.error?.code === 'KIT_ALREADY_DELIVERED') {
    setKitEmailCode('');
    showOverlay('warning', 'Kit ya entregado', 'La entrega ya está registrada. No entregues otro kit.');
    return;
  }
  showOverlay(
    'error',
    'No pudimos confirmar la entrega',
    err?.response?.data?.error?.message ||
      'Se necesita conexión. Consultá el estado del retiro antes de entregar el kit.'
  );
  return;
}
