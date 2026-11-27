import OperationalCheckpointRow from './OperationalCheckpointRow.jsx';
import MapPopover from '../MapPopover';
import { Plus } from 'lucide-react';
import PageErrorBanner from '../../PageErrorBanner';
import UpgradeCard from '../../entitlements/UpgradeCard';
import { Flag } from 'lucide-react';

export default function OperationalCheckpointNavigator({
  navigatorVisible,
  checkpointButtonRef,
  closeCheckpointPanel,
  checkpoints,
  canUpdateCheckpoints,
  startNewCheckpoint,
  loading,
  checkpointsStatus,
  retryCheckpoints,
  checkpointsAllowed,
  checkpointError,
  fetchLocations,
  historyEnabled,
  getStaffInsideCheckpoint,
  expandedCheckpointDetailsId,
  expandedCheckpointHistoryId,
  routes,
  selectedCheckpointId,
  focusCheckpoint,
  setEditor,
  deleteCheckpoint,
  setExpandedCheckpointDetailsId,
  setExpandedCheckpointHistoryId,
}) {
  return (
    <MapPopover
      open={navigatorVisible}
      anchorRef={checkpointButtonRef}
      onClose={closeCheckpointPanel}
      label="Checkpoints"
      className="w-[min(24rem,calc(100vw-1.5rem))]"
    >
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-3 py-2.5">
        <div>
          <h2 className="text-sm font-bold text-white">
            Checkpoints{' '}
            <span className="ml-1 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-text-secondary">
              {checkpoints.length}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-text-secondary">Seleccioná un punto para centrarlo en el mapa.</p>
        </div>
        {canUpdateCheckpoints && (
          <button
            type="button"
            onClick={() => {
              closeCheckpointPanel();
              startNewCheckpoint();
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-brand-primary px-2.5 text-xs font-bold text-[#07110D] hover:brightness-110"
          >
            <Plus size={14} />
            Nuevo
          </button>
        )}
      </div>
      {loading || checkpointsStatus === 'loading' ? (
        <div className="px-3 py-5 text-center text-sm text-text-secondary">Cargando checkpoints…</div>
      ) : checkpointsStatus === 'error' ? (
        <div className="p-3">
          <PageErrorBanner
            message="No pudimos verificar el acceso a checkpoints."
            onRetry={retryCheckpoints}
          />
        </div>
      ) : !checkpointsAllowed ? (
        <div className="p-3">
          <UpgradeCard
            compact
            title="Checkpoints"
            description="Definí puntos de control geográficos para supervisar la operación de tu evento."
            icon={Flag}
          />
        </div>
      ) : checkpointError ? (
        <div className="p-3">
          <PageErrorBanner message={checkpointError} onRetry={() => fetchLocations(false, historyEnabled)} />
        </div>
      ) : checkpoints.length === 0 ? (
        <div className="px-3 py-5 text-center text-sm text-text-secondary">
          Todavía no hay checkpoints configurados para este evento.
        </div>
      ) : (
        <div className="py-1">
          {checkpoints.map((checkpoint) => {
            const staffInside = getStaffInsideCheckpoint(checkpoint);
            const crossings = checkpoint.crossings || [];
            const expanded = expandedCheckpointDetailsId === checkpoint.id;
            const showAllCrossings = expandedCheckpointHistoryId === checkpoint.id;
            const visibleCrossings = showAllCrossings ? crossings : crossings.slice(0, 3);
            const checkpointRoutes = routes.filter((route) =>
              (route.checkpoint_items || route.checkpoints || []).some(
                (item) => String(item.id || item.checkpoint_id) === String(checkpoint.id)
              )
            );
            return (
              <OperationalCheckpointRow
                key={checkpoint.id}
                checkpoint={checkpoint}
                selectedCheckpointId={selectedCheckpointId}
                focusCheckpoint={focusCheckpoint}
                closeCheckpointPanel={closeCheckpointPanel}
                staffInside={staffInside}
                crossings={crossings}
                canUpdateCheckpoints={canUpdateCheckpoints}
                setEditor={setEditor}
                deleteCheckpoint={deleteCheckpoint}
                expanded={expanded}
                setExpandedCheckpointDetailsId={setExpandedCheckpointDetailsId}
                visibleCrossings={visibleCrossings}
                setExpandedCheckpointHistoryId={setExpandedCheckpointHistoryId}
                showAllCrossings={showAllCrossings}
                checkpointRoutes={checkpointRoutes}
              />
            );
          })}
        </div>
      )}
    </MapPopover>
  );
}
