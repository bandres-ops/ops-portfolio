import OperationalCheckpointNavigator from './OperationalCheckpointNavigator.jsx';
import OperationalLayerMenu from './OperationalLayerMenu.jsx';
import OperationalMapToolbar from './OperationalMapToolbar.jsx';

import StaffLocationPanel from '../StaffLocationPanel';
import OperationalMapCanvas from '../OperationalMapCanvas';
import { ChevronUp } from 'lucide-react';
import { HISTORY_WINDOW_HOURS } from '../../../utils/mapUtils';
export default function OperationalMapSurface(props) {
  const {
    embedded,
    openMapMenu,
    navigatorVisible,
    checkpoints,
    setHistoryEnabled,
    historyEnabled,
    setSelectedStaffId,
    teamButtonRef,
    closeMapMenu,
    visibleLayers,
    loading,
    routes,
    selectedCheckpointId,
    setEditor,
    visibleStaff,
    knownLocationCount,
    onlineCount,
    selectedStaffId,
    focusStaff,
    canReadLocations,
    onAlertStaff,
    mapInstanceRef,
    markViewportControlled,
    locationSelectionMode,
    selectionDraft,
    setPendingLocation,
    setSelectionDraft,
    setLocationSelectionMode,
    pendingLocation,
    selectedSearchLocation,
    mappedStaff,
    setSelectedCheckpointId,
    incidents,
    onIncidentSelect,
    vehiclePositions,
    selectVehicle,
    vehicleTrail,
    selectedRouteId,
    onRouteSelect,
    routeGroups,
    applyInitialViewport,
    cancelLocationSelection,
    navigate,
    eventId,
  } = props;

  return (
    <div
      className={`relative min-h-0 flex-1 overflow-hidden bg-surface ${
        embedded ? '' : 'rounded-2xl border border-border shadow-sm'
      }`}
    >
      {/* Map Canvas */}
      <div
        className={`relative z-0 flex min-w-0 flex-col overflow-hidden bg-surface ${
          embedded ? 'h-full' : 'h-full rounded-xl border border-border shadow-sm'
        }`}
      >
        {/* Map Action Bar */}
        <OperationalMapToolbar {...props} />

        <OperationalLayerMenu {...props} />

        <OperationalCheckpointNavigator {...props} />

        <StaffLocationPanel
          openMapMenu={openMapMenu}
          teamButtonRef={teamButtonRef}
          closeMapMenu={closeMapMenu}
          visibleStaff={visibleStaff}
          knownLocationCount={knownLocationCount}
          onlineCount={onlineCount}
          loading={loading}
          selectedStaffId={selectedStaffId}
          focusStaff={focusStaff}
          canReadLocations={canReadLocations}
          setSelectedStaffId={setSelectedStaffId}
          setHistoryEnabled={setHistoryEnabled}
          onAlertStaff={onAlertStaff}
        />

        <OperationalMapCanvas
          mapInstanceRef={mapInstanceRef}
          markViewportControlled={markViewportControlled}
          navigatorVisible={navigatorVisible}
          locationSelectionMode={locationSelectionMode}
          selectionDraft={selectionDraft}
          setPendingLocation={setPendingLocation}
          setSelectionDraft={setSelectionDraft}
          setLocationSelectionMode={setLocationSelectionMode}
          setEditor={setEditor}
          pendingLocation={pendingLocation}
          selectedSearchLocation={selectedSearchLocation}
          visibleLayers={visibleLayers}
          checkpoints={checkpoints}
          mappedStaff={mappedStaff}
          selectedCheckpointId={selectedCheckpointId}
          setSelectedCheckpointId={setSelectedCheckpointId}
          incidents={incidents}
          onIncidentSelect={onIncidentSelect}
          vehiclePositions={vehiclePositions}
          selectVehicle={selectVehicle}
          vehicleTrail={vehicleTrail}
          routes={routes}
          selectedRouteId={selectedRouteId}
          onRouteSelect={onRouteSelect}
          historyEnabled={historyEnabled}
          routeGroups={routeGroups}
          selectedStaffId={selectedStaffId}
          focusStaff={focusStaff}
          applyInitialViewport={applyInitialViewport}
          embedded={embedded}
          cancelLocationSelection={cancelLocationSelection}
        />
        {embedded && (
          <button
            type="button"
            onClick={() => navigate(`/event/${eventId}/operations/incidents`)}
            className="absolute bottom-5 left-5 z-[400] inline-flex h-11 items-center gap-2.5 rounded-xl border border-white/10 bg-[#07110D]/95 px-4 text-xs font-semibold text-white shadow-[0_14px_35px_rgba(0,0,0,.32)] backdrop-blur-xl transition hover:border-brand-primary/50"
          >
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                (incidents || []).some((item) => item.severity === 'CRITICAL')
                  ? 'bg-danger'
                  : 'bg-brand-primary'
              }`}
            />
            {(incidents || []).some((item) => item.severity === 'CRITICAL')
              ? `${
                  (incidents || []).filter((item) => item.severity === 'CRITICAL').length
                } incidentes críticos`
              : 'Sin incidentes críticos'}
            <ChevronUp size={14} className="ml-1 text-text-muted" />
          </button>
        )}

        {historyEnabled && (
          <div className="p-3 bg-background border-t border-border text-xs font-medium text-text-secondary">
            Mostrando trayectoria generada con pings de las últimas{' '}
            <span className="font-bold text-text-primary">{HISTORY_WINDOW_HOURS} horas</span>.
          </div>
        )}
      </div>
    </div>
  );
}
