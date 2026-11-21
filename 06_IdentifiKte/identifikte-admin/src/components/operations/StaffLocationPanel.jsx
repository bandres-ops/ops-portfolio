import { Clock3, Navigation, BellRing } from 'lucide-react';
import { LOCATION_STATUS_LABELS } from '../../utils/mapUtils';
import MapPopover from './MapPopover';
export default function StaffLocationPanel({
  openMapMenu,
  teamButtonRef,
  closeMapMenu,
  visibleStaff,
  knownLocationCount,
  onlineCount,
  loading,
  selectedStaffId,
  focusStaff,
  canReadLocations,
  setSelectedStaffId,
  setHistoryEnabled,
  onAlertStaff,
}) {
  return (
    <MapPopover
      open={openMapMenu === 'team'}
      anchorRef={teamButtonRef}
      onClose={closeMapMenu}
      label="Equipo en campo"
      className="w-[min(24rem,calc(100vw-1.5rem))]"
    >
      <div className="flex items-center justify-between gap-4 border-b border-white/10 px-3 py-2.5">
        <div>
          <h2 className="text-sm font-bold text-white">Equipo en campo</h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            {visibleStaff.length} integrantes activos · {knownLocationCount} con última ubicación conocida ·{' '}
            {onlineCount} con ubicación reciente.
          </p>
        </div>
        <div className="shrink-0 text-right">
          <strong className="text-sm text-white">{onlineCount}</strong>
          <span className="ml-1 text-xs text-text-muted">ubicaciones recientes</span>
        </div>
      </div>
      {loading ? (
        <div className="px-3 py-5 text-center text-sm text-text-secondary">Cargando ubicaciones…</div>
      ) : !visibleStaff.length ? (
        <div className="px-3 py-5 text-center text-sm text-text-secondary">
          No hay integrantes del equipo con ubicación para este evento.
        </div>
      ) : (
        <div className="py-1">
          {visibleStaff.map((location) => {
            const hasCoords = location.latitude != null && location.longitude != null;
            const selected = selectedStaffId === location.staff_id;
            const initials = (location.full_name || 'ST')
              .split(/\s+/)
              .map((part) => part[0])
              .join('')
              .slice(0, 2)
              .toUpperCase();
            return (
              <div
                key={location.staff_id}
                className={`flex items-center gap-2 rounded-xl px-2 py-2 transition ${
                  selected ? 'bg-brand-primary/[.09]' : 'hover:bg-white/[.045]'
                }`}
              >
                <button
                  type="button"
                  disabled={!hasCoords}
                  onClick={() => {
                    focusStaff(location);
                    closeMapMenu();
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left disabled:cursor-not-allowed disabled:opacity-55"
                  title={
                    hasCoords
                      ? `Ubicar a ${location.full_name || 'staff'} en el mapa`
                      : 'Esta persona todavía no compartió su ubicación'
                  }
                >
                  <span
                    className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border text-xs font-bold ${
                      selected ? 'border-brand-primary text-brand-primary' : 'border-white/15 text-white'
                    }`}
                  >
                    {initials}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-white">
                        {location.full_name || 'Staff'}
                      </span>
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          location.location_status === 'active'
                            ? 'bg-brand-primary'
                            : location.location_status === 'stale'
                            ? 'bg-warning'
                            : 'bg-text-muted'
                        }`}
                      />
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-text-secondary">
                      {location.role || 'Staff operativo'} ·{' '}
                      {LOCATION_STATUS_LABELS[location.location_status] || 'Sin ubicación'}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-text-muted">
                      {hasCoords
                        ? location.address_label || 'Buscando dirección…'
                        : 'Sin ubicación registrada'}
                    </span>
                  </span>
                  <Navigation size={15} className="shrink-0 text-text-muted" />
                </button>
                {canReadLocations && (
                  <button
                    type="button"
                    aria-label={`Ver historial de ${location.full_name || 'staff'}`}
                    title="Ver historial"
                    onClick={() => {
                      setSelectedStaffId(location.staff_id);
                      setHistoryEnabled(true);
                      if (hasCoords) focusStaff(location);
                      closeMapMenu();
                    }}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-text-secondary hover:border-brand-primary/50 hover:text-brand-primary"
                  >
                    <Clock3 size={15} />
                  </button>
                )}
                {onAlertStaff && (
                  <button
                    type="button"
                    aria-label={`Enviar alerta a ${location.full_name || 'staff'}`}
                    title="Enviar alerta"
                    onClick={() => {
                      onAlertStaff(location);
                      closeMapMenu();
                    }}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-text-secondary hover:border-warning/50 hover:text-warning"
                  >
                    <BellRing size={15} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </MapPopover>
  );
}
