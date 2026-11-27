import { MapPin } from 'lucide-react';
import { Navigation } from 'lucide-react';
import { Edit3 } from 'lucide-react';
import { Trash2 } from 'lucide-react';
import { ChevronDown } from 'lucide-react';
import { formatTime } from '../../../utils/mapUtils';
export default function OperationalCheckpointRow({
  checkpoint,
  selectedCheckpointId,
  focusCheckpoint,
  closeCheckpointPanel,
  staffInside,
  crossings,
  canUpdateCheckpoints,
  setEditor,
  deleteCheckpoint,
  expanded,
  setExpandedCheckpointDetailsId,
  visibleCrossings,
  setExpandedCheckpointHistoryId,
  showAllCrossings,
  checkpointRoutes,
}) {
  return (
    <div
      key={checkpoint.id}
      className={`mx-1 rounded-xl transition ${
        selectedCheckpointId === checkpoint.id ? 'bg-brand-primary/[.09]' : 'hover:bg-white/[.045]'
      }`}
    >
      <div className="flex items-center gap-2 px-2 py-2">
        <button
          type="button"
          onClick={() => {
            focusCheckpoint(checkpoint);
            closeCheckpointPanel();
          }}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left"
          aria-label={`Ver ${checkpoint.name} en mapa`}
        >
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border ${
              selectedCheckpointId === checkpoint.id
                ? 'border-brand-primary text-brand-primary'
                : 'border-white/15 text-white'
            }`}
          >
            <MapPin size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">{checkpoint.name}</span>
            <span className="mt-0.5 block truncate text-xs text-text-secondary">
              Radio {checkpoint.radius} m · {staffInside.length} dentro · {crossings.length} cruzaron
            </span>
            {checkpoint.attendanceSummary && (
              <span className="mt-0.5 block truncate text-xs text-text-muted">
                Asistencia {checkpoint.attendanceSummary.present}/{checkpoint.attendanceSummary.expected} ·{' '}
                {checkpoint.attendanceSummary.pending} pendientes
              </span>
            )}
          </span>
          <Navigation size={15} className="shrink-0 text-text-muted" />
        </button>
        <div className="flex shrink-0 items-center gap-1">
          {canUpdateCheckpoints && (
            <button
              type="button"
              aria-label={`Editar ${checkpoint.name}`}
              title="Editar checkpoint"
              onClick={() => {
                closeCheckpointPanel();
                setEditor({
                  ...checkpoint,
                  lat: String(checkpoint.lat),
                  lng: String(checkpoint.lng),
                  radius: String(checkpoint.radius),
                });
              }}
              className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-text-secondary hover:border-brand-primary/50 hover:text-brand-primary"
            >
              <Edit3 size={15} />
            </button>
          )}
          {canUpdateCheckpoints && (
            <button
              type="button"
              aria-label={`Eliminar ${checkpoint.name}`}
              title="Eliminar checkpoint"
              onClick={() => {
                closeCheckpointPanel();
                deleteCheckpoint(checkpoint.id);
              }}
              className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-text-secondary hover:border-danger/50 hover:text-danger"
            >
              <Trash2 size={15} />
            </button>
          )}
          <button
            type="button"
            aria-label={`${expanded ? 'Ocultar' : 'Ver'} actividad de ${checkpoint.name}`}
            aria-expanded={expanded}
            onClick={() => setExpandedCheckpointDetailsId(expanded ? null : checkpoint.id)}
            className="grid h-9 w-8 place-items-center rounded-lg text-text-muted hover:bg-white/[.07] hover:text-white"
          >
            <ChevronDown size={15} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
      {expanded && (
        <div className="mx-3 mb-2 border-t border-white/10 py-2 text-xs text-text-secondary">
          <p className="font-semibold text-white">Staff adentro: {staffInside.length}</p>
          {staffInside.length > 0 && (
            <p className="mt-1 leading-5">{staffInside.map((staff) => staff.full_name).join(', ')}</p>
          )}
          <p className="mt-2 font-semibold text-white">Cruzaron: {crossings.length}</p>
          {visibleCrossings.length > 0 && (
            <ul className="mt-1 space-y-1">
              {visibleCrossings.map((crossing) => (
                <li key={crossing.staffId} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {crossing.staffName}
                    {crossing.crossingCount > 1 ? ` · ${crossing.crossingCount} cruces` : ''}
                  </span>
                  <time className="shrink-0">{formatTime(crossing.lastCrossedAt)}</time>
                </li>
              ))}
            </ul>
          )}
          {crossings.length > 3 && (
            <button
              type="button"
              className="mt-1 font-semibold text-brand-primary"
              onClick={() => setExpandedCheckpointHistoryId(showAllCrossings ? null : checkpoint.id)}
            >
              {showAllCrossings ? 'Ver menos' : 'Ver todos los cruces'}
            </button>
          )}
          {checkpointRoutes.length > 0 && (
            <p className="mt-2">Rutas: {checkpointRoutes.map((route) => route.name).join(', ')}</p>
          )}
        </div>
      )}
    </div>
  );
}
