import { Sidebar } from '../layout/Sidebar';
import ScannerToolbar from './ScannerToolbar.jsx';
import ScannerCameraSurface from './ScannerCameraSurface.jsx';
import ScannerResultOverlay from './ScannerResultOverlay.jsx';
import ScannerSearchPanel from './ScannerSearchPanel.jsx';
import ScannerIncidentDialog from './ScannerIncidentDialog.jsx';
import ScannerParticipantDialog from './ScannerParticipantDialog.jsx';
import ConfirmDialog from '../staff/ConfirmDialog';
export default function StaffScannerView({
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
}) {
  return (
    <div className="flex h-dvh bg-black overflow-hidden relative font-sans">
      {/* SIDEBAR (Only visible on large screens really) */}
      <div className="shrink-0 bg-background h-full border-r border-[#30383A]">
        <Sidebar eventId={eventId} />
      </div>

      {/* SCANNER CONTAINER */}
      <div className="flex-1 flex flex-col relative min-w-0 bg-[#121416]">
        <div className="absolute left-4 right-4 top-24 z-40 flex flex-wrap items-center gap-2">
          <label className="rounded-lg bg-[#1A1E1F] p-2 text-sm text-white">
            Operación
            <select
              aria-label="Operación del escáner"
              disabled={kitBusy}
              value={scannerMode}
              onChange={(event) => {
                setScannerMode(event.target.value);
                setKitEmailCode('');
                lastCodeRef.current = '';
                cooldownRef.current = 0;
              }}
              className="ml-2 bg-[#1A1E1F]"
            >
              <option value="entry">Ingreso con carnet</option>
              <option value="kits">Retiro de kits</option>
            </select>
          </label>
          {scannerMode === 'kits' && kitEmailCode && (
            <button
              type="button"
              disabled={kitBusy}
              onClick={() => {
                setKitEmailCode('');
                lastCodeRef.current = '';
                cooldownRef.current = 0;
              }}
              className="rounded-lg bg-[#1A1E1F] p-2 text-sm text-white"
            >
              Cancelar retiro
            </button>
          )}
        </div>

        {/* HEADER */}
        <ScannerToolbar
          offlineScannerStatus={offlineScannerStatus}
          prepareOfflineScanner={prepareOfflineScanner}
          navigator={navigator}
          offlineSyncing={offlineSyncing}
          setIncidentDialogOpen={setIncidentDialogOpen}
          gpsEntitlementStatus={gpsEntitlementStatus}
          gpsAllowed={gpsAllowed}
          locationStatus={locationStatus}
          startGPS={startGPS}
          torchSupported={torchSupported}
          toggleTorch={toggleTorch}
          torchEnabled={torchEnabled}
          toggleCamera={toggleCamera}
          logout={logout}
        />

        {/* FULL SCREEN CAMERA */}
        <ScannerCameraSurface
          videoRef={videoRef}
          cameraStatus={cameraStatus}
          startCamera={startCamera}
          processingRef={processingRef}
        />

        {/* VALIDATION OVERLAY (Bottom Sheet Card Style) */}
        <ScannerResultOverlay overlayState={overlayState} setOverlayState={setOverlayState} />

        {/* BOTTOM SHEET: MANUAL SEARCH & HISTORY */}
        <ScannerSearchPanel
          manualCode={manualCode}
          handleSearch={handleSearch}
          isSearching={isSearching}
          searchResults={searchResults}
          openParticipantModal={openParticipantModal}
          maskEmail={maskEmail}
          recentScans={recentScans}
        />

        <ScannerIncidentDialog
          incidentDialogOpen={incidentDialogOpen}
          incidentSaving={incidentSaving}
          setIncidentDialogOpen={setIncidentDialogOpen}
          submitIncident={submitIncident}
          incidentForm={incidentForm}
          setIncidentForm={setIncidentForm}
        />

        {/* PARTICIPANT DETAIL MODAL */}
        <ScannerParticipantDialog
          isModalOpen={isModalOpen}
          setIsModalOpen={setIsModalOpen}
          selectedParticipant={selectedParticipant}
          eventData={eventData}
          logo={logo}
          formSchema={formSchema}
          maskEmail={maskEmail}
          mappedCustomFields={mappedCustomFields}
          showMedicalInfo={showMedicalInfo}
          handleMedicalReveal={handleMedicalReveal}
          submitCode={submitCode}
          scannerMode={scannerMode}
          setUndoConfirmOpen={setUndoConfirmOpen}
        />

        {undoConfirmOpen && (
          <ConfirmDialog
            onClose={() => setUndoConfirmOpen(false)}
            onConfirm={() => {
              toggleCheckIn(selectedParticipant, false);
              setUndoConfirmOpen(false);
            }}
            title="Deshacer Ingreso"
            message={`¿Estás seguro que deseas deshacer el ingreso de ${
              selectedParticipant?.full_name || 'este participante'
            }?`}
            confirmLabel="Sí, deshacer"
          />
        )}
      </div>
    </div>
  );
}
