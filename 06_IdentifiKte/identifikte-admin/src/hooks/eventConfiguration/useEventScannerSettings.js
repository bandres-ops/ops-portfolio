import { useState } from 'react';
import { getScannerPreferences } from '../../utils/scannerPreferences';
import { saveScannerPreferences } from '../../utils/scannerPreferences';
export function useEventScannerSettings({ eventId, toast }) {
  const [scannerSettingsOpen, setScannerSettingsOpen] = useState(false);
  const [scannerFacingMode, setScannerFacingMode] = useState(() => getScannerPreferences(eventId).facingMode);
  const saveScannerSettings = () => {
    try {
      saveScannerPreferences(eventId, { facingMode: scannerFacingMode });
      setScannerSettingsOpen(false);
      toast.success('Preferencia del scanner guardada en este dispositivo.');
    } catch {
      toast.error('No pudimos guardar la preferencia del scanner en este dispositivo.');
    }
  };
  return {
    scannerSettingsOpen,
    setScannerSettingsOpen,
    scannerFacingMode,
    setScannerFacingMode,
    saveScannerSettings,
  };
}
