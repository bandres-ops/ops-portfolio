import { validateOfflineScan } from '../offlineScannerStore';
import { formatDateTime } from '../../utils/scanner/scannerPresentation.js';
export async function tryLegacyOfflineScan({
  offlineScope,
  normalizedCode,
  setOfflineScannerStatus,
  setRecentScans,
  cooldownRef,
  showOverlay,
}) {
  try {
    const offlineResult = await validateOfflineScan(offlineScope, normalizedCode);
    const registration = offlineResult.registration;
    if (offlineResult.status === 'valid') {
      setOfflineScannerStatus((current) => ({
        ...(current || {}),
        supported: true,
        ready: true,
        pending: offlineResult.pending,
      }));
      setRecentScans((previous) =>
        [
          {
            id: offlineResult.id,
            code: normalizedCode,
            status: 'valid',
            message: 'Ingreso guardado sin conexión',
            registration: { ...registration, checked_in: true, checked_in_at: offlineResult.scannedAt },
            scannedAt: offlineResult.scannedAt,
          },
          ...previous,
        ].slice(0, 20)
      );
      cooldownRef.current = Date.now() + 5000;
      showOverlay(
        'success',
        'Acceso validado sin conexión',
        'Quedó guardado de forma cifrada y se confirmará al recuperar señal.',
        registration?.full_name,
        registration?.ticket_type || 'Entrada General'
      );
      return true;
    }
    if (offlineResult.status === 'already_used') {
      showOverlay(
        'warning',
        'Este código ya fue utilizado',
        `Se registró el ingreso el ${formatDateTime(registration?.checked_in_at)}`,
        registration?.full_name
      );
      return true;
    }
    if (offlineResult.status === 'cache_expired') {
      showOverlay(
        'error',
        'Caché vencida',
        'Conectá este teléfono para actualizar las entradas antes de seguir escaneando.'
      );
      return true;
    }
    if (offlineResult.status === 'invalid') {
      showOverlay(
        'error',
        'No reconocemos este código',
        'No está en las entradas descargadas para este evento.'
      );
      return true;
    }
  } catch (offlineError) {
    console.error('No se pudo validar el escaneo sin conexión.', offlineError);
  }

  return false;
}
