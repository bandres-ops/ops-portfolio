import { Layers } from 'lucide-react';
import { ChevronDown } from 'lucide-react';
import { MapPin } from 'lucide-react';
import { Route } from 'lucide-react';
import { MapSearch } from '../../ui/MapSearch';
import { Plus } from 'lucide-react';
import { LockKeyhole } from 'lucide-react';
import { Users } from 'lucide-react';
export default function OperationalMapToolbar({
  layersButtonRef,
  openMapMenu,
  setOpenMapMenu,
  showNavigator,
  checkpointButtonRef,
  navigatorVisible,
  toggleCheckpointPanel,
  checkpoints,
  setHistoryEnabled,
  historyEnabled,
  setSelectedStaffId,
  handleMapSearch,
  clearSearchLocation,
  canUpdateCheckpoints,
  checkpointsAllowed,
  startNewCheckpoint,
  selectTab,
  checkpointsStatus,
  canManageRoutes,
  createRoute,
  vehiclesStatus,
  vehiclesAllowed,
  teamButtonRef,
  viewLocations,
}) {
  return (
    <div className="pointer-events-auto absolute left-5 right-5 top-5 z-[400] flex min-h-14 items-center gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-[#07110D]/95 p-2 shadow-[0_18px_45px_rgba(0,0,0,.34)] backdrop-blur-xl custom-scrollbar">
      <div className="flex min-w-max flex-1 items-center gap-2 xl:min-w-0">
        <button
          ref={layersButtonRef}
          type="button"
          aria-expanded={openMapMenu === 'layers'}
          onClick={() => setOpenMapMenu((current) => (current === 'layers' ? null : 'layers'))}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[.035] px-3 text-xs font-semibold text-white transition hover:border-brand-primary/60 hover:bg-white/[.07]"
        >
          <Layers size={15} />
          Capas
          <ChevronDown size={13} />
        </button>
        {showNavigator && (
          <button
            ref={checkpointButtonRef}
            type="button"
            aria-expanded={navigatorVisible}
            aria-label="Mostrar checkpoints"
            onClick={toggleCheckpointPanel}
            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
              navigatorVisible
                ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary'
                : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60 hover:bg-white/[.07]'
            }`}
          >
            <MapPin size={15} />
            Checkpoints{' '}
            <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">{checkpoints.length}</span>
            <ChevronDown size={13} />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setHistoryEnabled((value) => !value);
            if (historyEnabled) setSelectedStaffId(null);
          }}
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
            historyEnabled
              ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary'
              : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60 hover:bg-white/[.07]'
          }`}
        >
          <Route size={15} />
          Rutas
          <ChevronDown size={13} />
        </button>
        <div className="min-w-[12rem] flex-1">
          <MapSearch onSelectLocation={handleMapSearch} onInvalidateSelection={clearSearchLocation} />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canUpdateCheckpoints && (
          <button
            type="button"
            onClick={checkpointsAllowed ? startNewCheckpoint : () => selectTab('checkpoints')}
            disabled={checkpointsStatus === 'loading'}
            className="flex h-10 items-center gap-1.5 rounded-xl border border-brand-primary bg-brand-primary px-3.5 text-xs font-bold text-[#07110D] shadow-[0_0_18px_rgba(0,232,135,.22)] transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
          >
            <Plus size={15} />
            Nuevo checkpoint
          </button>
        )}
        {canManageRoutes && (
          <button
            type="button"
            onClick={createRoute}
            disabled={vehiclesStatus === 'loading'}
            title={
              vehiclesStatus === 'ready' && !vehiclesAllowed ? 'Disponible con Enterprise' : 'Crear una ruta'
            }
            className={`flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition disabled:cursor-wait disabled:opacity-60 ${
              vehiclesAllowed
                ? 'border-brand-primary/70 bg-white/[.035] text-white hover:bg-brand-primary/10'
                : 'border-white/15 bg-white/[.035] text-text-secondary hover:border-brand-primary/40'
            }`}
          >
            {vehiclesAllowed ? <Plus size={15} /> : <LockKeyhole size={14} />}Nueva ruta
          </button>
        )}
        {showNavigator && (
          <button
            ref={teamButtonRef}
            type="button"
            aria-expanded={openMapMenu === 'team'}
            onClick={() => setOpenMapMenu((current) => (current === 'team' ? null : 'team'))}
            className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              openMapMenu === 'team'
                ? 'border-brand-primary/60 bg-brand-primary/15 text-brand-primary'
                : 'border-white/15 bg-white/[.035] text-white hover:border-brand-primary/60'
            }`}
            aria-label="Mostrar equipo en campo"
          >
            <Users size={15} />
            Equipo en campo{' '}
            <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px]">{viewLocations.length}</span>
            <ChevronDown size={13} />
          </button>
        )}
      </div>
    </div>
  );
}
