import { submitScannerCode } from '../../services/scanner/submitScannerCode.js';
import { useScannerCameraState } from './useScannerCameraState.js';
import { useScannerCamera } from './useScannerCamera.js';
import { useScannerFeedback } from './useScannerFeedback.js';
import { useScannerParticipant } from './useScannerParticipant.js';
import { useScannerOffline } from './useScannerOffline.js';
import { useScannerSearch } from './useScannerSearch.js';
import { useScannerIncident } from './useScannerIncident.js';
import { useScannerGps } from './useScannerGps.js';
import { useAuth } from '../../context/AuthContext';
import { useParams } from 'react-router-dom';
import { useState } from 'react';

import { useToast } from '../../context/ToastContext';
import { useRef } from 'react';

const logo = '/identifikte-isotipo-transparente.png';
export function useStaffScannerController() {
  const { logout, user } = useAuth();
  const { eventId } = useParams();
  const [scannerMode, setScannerMode] = useState('entry');
  const [kitEmailCode, setKitEmailCode] = useState('');
  const [kitBusy, setKitBusy] = useState(false);
  const {
    offlineScope,
    offlineScannerStatus,
    setOfflineScannerStatus,
    offlineSyncing,
    prepareOfflineScanner,
  } = useScannerOffline({ user, eventId, navigator });
  const toast = useToast();
  const {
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
  } = useScannerCameraState({ eventId });

  const processingRef = useRef(false);
  const cooldownRef = useRef(0);
  const lastCodeRef = useRef('');
  const { manualCode, setManualCode, searchResults, setSearchResults, isSearching, handleSearch } =
    useScannerSearch({ clearTimeout, setTimeout, eventId });
  const { locationStatus, startGPS, gpsEntitlementStatus, gpsAllowed } = useScannerGps({ eventId });

  const { recentScans, setRecentScans, overlayState, setOverlayState, showOverlay } = useScannerFeedback({
    navigator,
    setTimeout,
  });

  const {
    selectedParticipant,
    isModalOpen,
    setIsModalOpen,
    formSchema,
    undoConfirmOpen,
    setUndoConfirmOpen,
    showMedicalInfo,
    maskEmail,
    eventData,
    handleMedicalReveal,
    openParticipantModal,
    mappedCustomFields,
  } = useScannerParticipant({ eventId });

  const {
    incidentDialogOpen,
    setIncidentDialogOpen,
    incidentSaving,
    incidentForm,
    setIncidentForm,
    submitIncident,
  } = useScannerIncident({ navigator, toast, eventId, crypto });

  const submitCode = (rawCode, method = 'camera') =>
    submitScannerCode(rawCode, method, {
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
    });
  const { startCamera, toggleTorch, toggleCamera } = useScannerCamera({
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
  });

  const toggleCheckIn = async (registration, newCheckedInState) => {
    try {
      if (newCheckedInState) {
        setIsModalOpen(false);
        await submitCode(registration.qrCodeValue || registration.qr_code, 'manual');
        return;
      } else {
        toast.error('Revertir ingreso no está completamente implementado en el backend.');
        return;
      }
    } catch (err) {
      toast.error('Error al actualizar estado');
      console.error(err);
    }
  };

  return {
    eventId,
    kitBusy,
    scannerMode,
    setScannerMode,
    setKitEmailCode,
    lastCodeRef,
    cooldownRef,
    kitEmailCode,
    offlineScannerStatus,
    prepareOfflineScanner,
    navigator,
    offlineSyncing,
    setIncidentDialogOpen,
    gpsEntitlementStatus,
    gpsAllowed,
    locationStatus,
    startGPS,
    torchSupported,
    toggleTorch,
    torchEnabled,
    toggleCamera,
    logout,
    videoRef,
    cameraStatus,
    startCamera,
    processingRef,
    overlayState,
    setOverlayState,
    manualCode,
    handleSearch,
    isSearching,
    searchResults,
    openParticipantModal,
    maskEmail,
    recentScans,
    incidentDialogOpen,
    incidentSaving,
    submitIncident,
    incidentForm,
    setIncidentForm,
    isModalOpen,
    setIsModalOpen,
    selectedParticipant,
    eventData,
    logo,
    formSchema,
    mappedCustomFields,
    showMedicalInfo,
    handleMedicalReveal,
    submitCode,
    setUndoConfirmOpen,
    undoConfirmOpen,
    toggleCheckIn,
  };
}
