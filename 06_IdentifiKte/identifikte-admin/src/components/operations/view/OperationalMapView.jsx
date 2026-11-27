import LegacyOperationalToolbar from './LegacyOperationalToolbar.jsx';
import OperationalMapStats from './OperationalMapStats.jsx';
import OperationalMapHeader from './OperationalMapHeader.jsx';
import OperationalMapSurface from './OperationalMapSurface.jsx';
import { Sidebar } from '../../layout/Sidebar';

import { Button } from '../../ui/Button';

import PageErrorBanner from '../../PageErrorBanner';

import CheckpointEditor from '../CheckpointEditor';
export default function OperationalMapView(props) {
  const {
    embedded,
    eventId,
    historyEnabled,
    fetchLocations,
    error,
    historyError,
    checkpoints,
    canManageRoutes,
    setEditor,
    setPendingLocation,
    pendingLocation,
    selectedSearchLocation,
    editor,
    attendanceControls,
    savingCheckpoints,
    changeCheckpointLocation,
    handleCheckpointSubmit,
    routeGuard,
    routeBusy,
    setRouteGuard,
    deleteRoutesAndCheckpoint,
    replaceCheckpointAndDelete,
  } = props;
  return (
    <div
      className={`flex ${
        embedded ? 'h-full min-h-0' : 'h-screen'
      } bg-background relative page-transition-enter overflow-hidden`}
    >
      {!embedded && <Sidebar eventId={eventId} />}
      <main
        className={`flex-1 min-w-0 ${
          embedded ? 'flex h-full min-h-0 flex-col p-0' : 'p-4 sm:p-5 lg:p-8 overflow-y-auto'
        } relative z-10 custom-scrollbar`}
      >
        {/* Header */}
        <OperationalMapHeader {...props} />

        <PageErrorBanner
          message={error}
          onRetry={() => fetchLocations(true, historyEnabled)}
          className="mb-6"
        />
        {historyEnabled && historyError && (
          <PageErrorBanner
            message={historyError}
            onRetry={() => fetchLocations(false, true)}
            className="mb-6"
          />
        )}
        {false && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-primary/30 bg-brand-primary/5 px-4 py-3 text-sm">
            <span>El mapa en vivo y el GPS están disponibles con Pro.</span>
            <Button variant="outline" onClick={() => {}}>
              Ver Pro
            </Button>
          </div>
        )}

        {/* Stats */}
        <OperationalMapStats {...props} />

        <LegacyOperationalToolbar {...props} />

        {/* Map Layout */}
        <OperationalMapSurface {...props} />
        <CheckpointEditor
          editor={editor}
          canManageRoutes={canManageRoutes}
          attendanceControls={attendanceControls}
          checkpoints={checkpoints}
          selectedSearchLocation={selectedSearchLocation}
          savingCheckpoints={savingCheckpoints}
          setEditor={setEditor}
          setPendingLocation={setPendingLocation}
          pendingLocation={pendingLocation}
          changeCheckpointLocation={changeCheckpointLocation}
          handleCheckpointSubmit={handleCheckpointSubmit}
          routeGuard={routeGuard}
          routeBusy={routeBusy}
          setRouteGuard={setRouteGuard}
          deleteRoutesAndCheckpoint={deleteRoutesAndCheckpoint}
          replaceCheckpointAndDelete={replaceCheckpointAndDelete}
        />
      </main>
    </div>
  );
}
