import MapPopover from '../MapPopover';
export default function OperationalLayerMenu({
  openMapMenu,
  layersButtonRef,
  closeMapMenu,
  visibleLayers,
  toggleLayer,
}) {
  return (
    <MapPopover
      open={openMapMenu === 'layers'}
      anchorRef={layersButtonRef}
      onClose={closeMapMenu}
      label="Capas visibles"
      className="w-48"
    >
      <div className="px-2 pb-1.5 pt-1 text-[11px] font-bold text-text-muted">MOSTRAR EN EL MAPA</div>
      {[
        ['staff', 'Equipo'],
        ['checkpoints', 'Checkpoints'],
        ['routes', 'Rutas'],
        ['incidents', 'Incidentes'],
        ['vehicles', 'Vehículos'],
      ].map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="menuitemcheckbox"
          aria-checked={visibleLayers[id]}
          onClick={() => toggleLayer(id)}
          className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-medium text-text-secondary transition hover:bg-white/[.07] hover:text-white"
        >
          <span>{label}</span>
          <span
            className={`grid h-4 w-4 place-items-center rounded-full border ${
              visibleLayers[id]
                ? 'border-brand-primary bg-brand-primary shadow-[0_0_8px_rgba(0,232,135,.35)]'
                : 'border-white/25'
            }`}
          >
            {visibleLayers[id] && <span className="h-1.5 w-1.5 rounded-full bg-[#07110D]" />}
          </span>
        </button>
      ))}
    </MapPopover>
  );
}
