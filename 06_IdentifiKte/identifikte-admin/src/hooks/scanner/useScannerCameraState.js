import { useRef } from 'react';
import { useState } from 'react';
import { getScannerPreferences } from '../../utils/scannerPreferences';
export function useScannerCameraState({ eventId }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const scanTimerRef = useRef(null);
  const detectLockRef = useRef(false);
  const [cameraStatus, setCameraStatus] = useState('idle');
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [facingMode, setFacingMode] = useState(() => getScannerPreferences(eventId).facingMode);
  return {
    videoRef,
    streamRef,
    detectorRef,
    scanTimerRef,
    detectLockRef,
    cameraStatus,
    setCameraStatus,
    torchEnabled,
    setTorchEnabled,
    torchSupported,
    setTorchSupported,
    facingMode,
    setFacingMode,
  };
}
