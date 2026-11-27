import { useRef } from 'react';
import { saveScannerPreferences } from '../../utils/scannerPreferences';
export function useScannerCameraControls({
  scanTimerRef,
  streamRef,
  videoRef,
  setCameraStatus,
  setTorchSupported,
  setTorchEnabled,
  facingMode,
  navigator,
  showOverlay,
  setFacingMode,
  eventId,
  torchEnabled,
}) {
  const cameraEpoch = useRef(0);
  const stopCamera = (status = 'idle') => {
    cameraEpoch.current += 1;
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.stop();
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setCameraStatus(status);
    setTorchSupported(false);
    setTorchEnabled(false);
  };
  const startCamera = async (mode = facingMode) => {
    stopCamera('idle');
    const requestEpoch = cameraEpoch.current; // Ensure previous is stopped cleanly

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus('error');
      showOverlay('error', 'Error de cámara', 'Necesitamos acceso a la cámara para escanear códigos.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 720 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (requestEpoch !== cameraEpoch.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      if (requestEpoch !== cameraEpoch.current) return;
      setCameraStatus('active');
      setFacingMode(mode);
      try {
        saveScannerPreferences(eventId, { facingMode: mode });
      } catch {
        /* Camera operation should not depend on browser storage. */
      }

      // Check if torch is supported
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities ? track.getCapabilities() : {};
      if (capabilities.torch) {
        setTorchSupported(true);
      } else {
        setTorchSupported(false);
      }
    } catch (err) {
      if (requestEpoch !== cameraEpoch.current) return;
      console.error(err);
      setCameraStatus('error');
      showOverlay('error', 'Error de cámara', 'Necesitamos acceso a la cámara para escanear códigos.');
    }
  };
  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (!track) return;

    try {
      const newTorchState = !torchEnabled;
      await track.applyConstraints({
        advanced: [{ torch: newTorchState }],
      });
      setTorchEnabled(newTorchState);
    } catch (err) {
      console.error('Error toggling torch:', err);
    }
  };
  const toggleCamera = () => {
    const newMode = facingMode === 'environment' ? 'user' : 'environment';
    startCamera(newMode);
  };
  return { stopCamera, startCamera, toggleTorch, toggleCamera };
}
