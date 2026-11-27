import { PageHeader } from '../../ui/PageHeader';
import { Wifi } from 'lucide-react';
import { WifiOff } from 'lucide-react';
import { Route } from 'lucide-react';
import { Button } from '../../ui/Button';
import { Plus } from 'lucide-react';
import { RefreshCw } from 'lucide-react';
export default function OperationalMapHeader({
  embedded,
  connected,
  canReadLocations,
  historyEnabled,
  setHistoryEnabled,
  setSelectedStaffId,
  checkpointsAllowed,
  canUpdateCheckpoints,
  activeTab,
  startNewCheckpoint,
  fetchLocations,
  refreshing,
}) {
  return (
    !embedded && (
      <PageHeader
        title="Mapa Operativo"
        subtitle="Seguimiento en tiempo real del staff activo del evento."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase border ${
                connected
                  ? 'bg-semantic-success/10 text-success border-semantic-success/20'
                  : 'bg-input-background text-text-muted border-border'
              }`}
            >
              {connected ? <Wifi size={14} /> : <WifiOff size={14} />}
              {connected ? 'En vivo' : 'Reconectando'}
            </span>
            {canReadLocations && (
              <button
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border transition-colors ${
                  historyEnabled
                    ? 'bg-brand-green/10 text-brand-primary border-brand-green/30'
                    : 'bg-surface text-text-secondary border-border hover:text-text-primary'
                }`}
                onClick={() => {
                  setHistoryEnabled((value) => !value);
                  if (historyEnabled) setSelectedStaffId(null);
                }}
              >
                <Route size={14} />
                {historyEnabled ? 'Historial activo' : 'Ver historial'}
              </button>
            )}
            {checkpointsAllowed && canUpdateCheckpoints && activeTab === 'checkpoints' && (
              <Button variant="primary" size="compact" onClick={startNewCheckpoint}>
                <Plus size={14} />
                Nuevo checkpoint
              </Button>
            )}
            <Button
              variant="secondary"
              size="compact"
              onClick={() => fetchLocations(false)}
              disabled={refreshing}
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            </Button>
          </div>
        }
      />
    )
  );
}
