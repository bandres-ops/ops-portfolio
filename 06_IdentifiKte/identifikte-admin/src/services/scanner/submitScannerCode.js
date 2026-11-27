import { presentScannerResult } from './presentScannerResult.js';
import { handleScannerFailure } from './handleScannerFailure.js';
import { submitKitScan } from './submitKitScan.js';
import { normalizeScannerCode } from '../../utils/scanner/scannerPresentation.js';
import api from '../api';

export async function submitScannerCode(
  rawCode,
  method = 'camera',
  {
    processingRef,
    lastCodeRef,
    cooldownRef,
    scannerMode,
    setKitBusy,
    kitEmailCode,
    showOverlay,
    eventId,
    setKitEmailCode,
    setRecentScans,
    offlineScope,
    navigator,
    setOfflineScannerStatus,
    setManualCode,
    setSearchResults,
  }
) {
  void method;
  const normalizedCode = normalizeScannerCode(rawCode);
  if (!normalizedCode) return;

  if (processingRef.current) return;
  if (lastCodeRef.current === normalizedCode && Date.now() < cooldownRef.current) return;

  lastCodeRef.current = normalizedCode;
  // Base cooldown
  cooldownRef.current = Date.now() + 3000;
  processingRef.current = true;

  try {
    if (scannerMode === 'kits') {
      await submitKitScan({
        setKitBusy,
        kitEmailCode,
        normalizedCode,
        showOverlay,
        eventId,
        setKitEmailCode,
      });
      return;
    }
    if (/^idk:v[12]:/.test(normalizedCode)) {
      showOverlay(
        'warning',
        'QR para retiro de kit',
        'Elegí Retiro de kits. Para ingresar al evento usá el carnet.'
      );
      return;
    }
    const { data } = await api.post(`/api/events/${eventId}/scanner/scan`, { code: normalizedCode });
    const result = data?.data || {};
    const status = result.status || 'invalid';

    await presentScannerResult({
      result,
      normalizedCode,
      status,
      setRecentScans,
      offlineScope,
      cooldownRef,
      showOverlay,
    });
  } catch (err) {
    await handleScannerFailure({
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
    });
  } finally {
    processingRef.current = false;
    setKitBusy(false);
    setManualCode('');
    setSearchResults([]);
  }
}
