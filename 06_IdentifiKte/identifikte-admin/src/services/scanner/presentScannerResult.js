import { markOfflineScannerCheckedIn } from '../offlineScannerStore';
import { formatDateTime } from '../../utils/scanner/scannerPresentation.js';
export async function presentScannerResult({
  result,
  normalizedCode,
  status,
  setRecentScans,
  offlineScope,
  cooldownRef,
  showOverlay,
}) {
  const newScan = {
    id: result.registration?.id || Date.now().toString(),
    code: normalizedCode,
    status,
    message: result.message,
    registration: result.registration,
    scannedAt: new Date().toISOString(),
  };

  setRecentScans((prev) => {
    if (prev.length > 0 && prev[0].code === newScan.code && prev[0].status === newScan.status) {
      return prev;
    }
    return [newScan, ...prev].slice(0, 20);
  });

  if (status === 'valid') {
    if (!normalizedCode.startsWith('idk:p1:')) {
      void markOfflineScannerCheckedIn(offlineScope, normalizedCode, result.checkedInAt).catch(() => {});
    }
    // Enforce cooldown after success so we don't scan it again immediately
    cooldownRef.current = Date.now() + 5000;
    showOverlay(
      'success',
      'Acceso válido',
      'Ingreso registrado correctamente.',
      result.registration?.full_name,
      result.registration?.ticket_type?.name || 'Entrada General'
    );
  } else if (status === 'already_used') {
    showOverlay(
      'warning',
      'Este código ya fue utilizado',
      `El ingreso se registró el ${formatDateTime(result.registration?.checked_in_at)}`,
      result.registration?.full_name
    );
  } else if (status === 'no_registration') {
    showOverlay(
      'error',
      'Sin inscripción para este evento',
      result.message || 'El participante no tiene una inscripción vinculada a este evento.',
      result.participant?.full_name
    );
  } else if (status === 'wrong_event') {
    showOverlay('error', 'Este código pertenece a otro evento', 'El ticket no es válido para este evento.');
  } else if (status === 'invalid' || status === 'not_found') {
    showOverlay(
      'error',
      'No encontramos una entrada asociada a este código',
      'Por favor, verificá que el QR sea correcto.'
    );
  } else {
    showOverlay(
      'error',
      'No pudimos reconocer este código QR',
      result.message || 'Verificá el código e intentá nuevamente.'
    );
  }
}
