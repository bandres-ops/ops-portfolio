import { useScannerCameraControls } from './useScannerCameraControls.js';
import { useRef } from 'react';

import { useEffect } from 'react';
import { BrowserQRCodeReader } from '@zxing/library';
export function useScannerCamera({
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
  cameraStatus,
  detectorRef,
  detectLockRef,
  processingRef,
  overlayState,
  submitCode,
  scannerMode,
  kitEmailCode,
}) {
  const { stopCamera, startCamera, toggleTorch, toggleCamera } = useScannerCameraControls({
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
  });

  const liveRef = useRef({ submitCode, startCamera, stopCamera, facingMode });
  useEffect(() => {
    liveRef.current = { submitCode, startCamera, stopCamera, facingMode };
  }, [submitCode, startCamera, stopCamera, facingMode]);
  useEffect(() => {
    if (cameraStatus !== 'active' || !detectorRef.current) return;

    scanTimerRef.current = window.setInterval(async () => {
      if (detectLockRef.current || processingRef.current || overlayState) return;

      try {
        const video = videoRef.current;
        if (!video || video.readyState !== 4) return;

        detectLockRef.current = true;
        const result = await detectorRef.current.decode(video);
        const rawValue = result?.getText();
        if (rawValue) await liveRef.current.submitCode(rawValue, 'camera');
      } catch {
        // Ignoramos cuando no encuentra QR
      } finally {
        detectLockRef.current = false;
      }
    }, 500);

    return () => {
      if (scanTimerRef.current) window.clearInterval(scanTimerRef.current);
    };
  }, [
    cameraStatus,
    eventId,
    overlayState,
    scannerMode,
    kitEmailCode,
    detectorRef,
    scanTimerRef,
    detectLockRef,
    processingRef,
    videoRef,
  ]);
  useEffect(() => {
    detectorRef.current = new BrowserQRCodeReader();
    liveRef.current.startCamera();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        liveRef.current.startCamera(liveRef.current.facingMode);
      } else {
        liveRef.current.stopCamera('paused');
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      liveRef.current.stopCamera();
    };
  }, [eventId, detectorRef]);
  return { startCamera, toggleTorch, toggleCamera };
}
