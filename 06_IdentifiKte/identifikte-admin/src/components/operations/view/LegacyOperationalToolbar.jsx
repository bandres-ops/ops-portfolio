import { formatTime } from '../../../utils/mapUtils';
import { Wifi } from 'lucide-react';
import { WifiOff } from 'lucide-react';
import { Button } from '../../ui/Button';
import { Route } from 'lucide-react';
import { Flag } from 'lucide-react';
import { Plus } from 'lucide-react';
import { RefreshCw } from 'lucide-react';
export default function LegacyOperationalToolbar({
  embedded,
  activeCount,
  onlineCount,
  checkpoints,
  lastUpdate,
  connected,
  canReadLocations,
  historyEnabled,
  setHistoryEnabled,
  setSelectedStaffId,
  checkpointsAllowed,
  showNavigator,
  resolvedNavigatorMode,
  toggleCheckpointPanel,
  canUpdateCheckpoints,
  startNewCheckpoint,
  fetchLocations,
  refreshing,
}) {
  return (
    false &&
    embedded && (
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-3 py-2.5 sm:px-4">
        <p className="min-w-0 text-[11px] text-text-secondary sm:text-xs">
          <span className="font-semibold text-text-primary">{activeCount} staff</span>
          <span className="mx-1.5 text-text-muted">·</span>
          {onlineCount} online
          <span className="mx-1.5 text-text-muted">·</span>
          {checkpoints.length} checkpoints
          <span className="mx-1.5 text-text-muted">·</span>Actualizado{' '}
          {lastUpdate ? formatTime(lastUpdate) : '--:--'}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider ${
              connected ? 'bg-semantic-success/10 text-success' : 'bg-semantic-warning/10 text-warning'
            }`}
          >
            {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
            {connected ? 'En vivo' : 'Reconectando'}
          </span>
          {canReadLocations && (
            <Button
              variant={historyEnabled ? 'primary' : 'ghost'}
              size="compact"
              onClick={() => {
                setHistoryEnabled((value) => !value);
                if (historyEnabled) setSelectedStaffId(null);
              }}
            >
              <Route size={13} />
              {historyEnabled ? 'Historial activo' : 'Historial'}
            </Button>
          )}
          {checkpointsAllowed && (
            <Button
              variant={showNavigator && resolvedNavigatorMode === 'checkpoints' ? 'secondary' : 'ghost'}
              size="compact"
              onClick={toggleCheckpointPanel}
            >
              <Flag size={13} />
              Checkpoints
            </Button>
          )}
          {checkpointsAllowed && canUpdateCheckpoints && (
            <Button variant="primary" size="compact" onClick={startNewCheckpoint}>
              <Plus size={13} />
              Checkpoint
            </Button>
          )}
          <Button
            variant="ghost"
            size="compact"
            aria-label="Actualizar mapa"
            onClick={() => fetchLocations(false)}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          </Button>
        </div>
      </div>
    )
  );
}
