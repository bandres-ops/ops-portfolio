import { presentKitFailure } from './presentKitFailure.js';
import { tryLegacyOfflineScan } from './tryLegacyOfflineScan.js';
import { isOfflineScannerSupported } from '../offlineScannerStore';

export async function handleScannerFailure({
  scannerMode,
  err,
  setKitEmailCode,
  showOverlay,
  normalizedCode,
  navigator,
  offlineScope,
  setOfflineScannerStatus,
  setRecentScans,
  cooldownRef,
}) {
  if (scannerMode === 'kits') {
    presentKitFailure({ err, setKitEmailCode, showOverlay });
    return;
  }
  if (!normalizedCode.startsWith('idk:p1:')) console.error(err);
  if (normalizedCode.startsWith('idk:p1:') && (!navigator.onLine || !err?.response)) {
    showOverlay(
      'error',
      'No se pudo verificar el QR permanente',
      'Este código requiere conexión al servidor. No se autorizó el ingreso.'
    );
    return;
  }
  const canUseOfflineCache = isOfflineScannerSupported() && (!navigator.onLine || !err?.response);
  if (
    canUseOfflineCache &&
    (await tryLegacyOfflineScan({
      offlineScope,
      normalizedCode,
      setOfflineScannerStatus,
      setRecentScans,
      cooldownRef,
      showOverlay,
    }))
  )
    return;
  showOverlay(
    'error',
    'Error de conexión',
    'No pudimos validar el código. Revisá tu conexión e intentá nuevamente.'
  );
}
