import { Link } from 'react-router-dom';
import { ArrowRight, UserCog } from 'lucide-react';
import { operationTypes, operationAge, operationStatus, priorities } from './operationLabels';

const PRIORITY_PILL = {
  urgent: 'bg-danger/10 text-danger',
  high: 'bg-warning/10 text-warning',
  normal: 'bg-info/10 text-info',
  low: 'bg-surface-elevated text-text-secondary',
};
const PRIORITY_DOT = {
  urgent: 'bg-danger',
  high: 'bg-warning',
  normal: 'bg-info',
  low: 'bg-text-muted',
};

const actionBase = 'inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

export default function PendingOperationList({ items, onAssign }) {
  return (
    <ul className="space-y-4">
      {items.map((item) => {
        const incidents = item.attempts > 0;
        return (
          <li key={item.key} className="rounded-2xl border border-border-subtle bg-surface p-5 transition-colors hover:border-border sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-bold tracking-[-0.015em] text-text-primary">{item.title}</h2>
                <p className="mt-1 text-sm text-text-secondary">
                  {item.organizationName}{item.eventName && ` · ${item.eventName}`} · {operationTypes[item.type]}
                </p>
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${PRIORITY_PILL[item.priority] || PRIORITY_PILL.normal}`}>
                <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[item.priority] || PRIORITY_DOT.normal}`} />
                Prioridad {(priorities[item.priority] || priorities.normal).toLowerCase()}
              </span>
            </div>

            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs font-medium text-text-muted">Estado de origen</dt>
                <dd className="mt-1 font-medium text-text-primary">{operationStatus(item.status)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-text-muted">Antigüedad desde el origen</dt>
                <dd className="table-number mt-1 font-medium text-text-primary" title={new Date(item.occurredAt).toLocaleString('es-AR')}>{operationAge(item.ageMinutes)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-text-muted">Responsable de seguimiento</dt>
                <dd className="mt-1 font-medium text-text-primary">{item.assignedTo?.name || 'Sin asignar'}{item.assignedTo && !item.assignedTo.active ? ' · cuenta inactiva' : ''}</dd>
              </div>
            </dl>

            {(incidents || item.nextAttemptAt || item.id) && (
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border-subtle pt-4 text-xs text-text-muted">
                {incidents && <span>Intentos registrados: <span className="table-number text-text-secondary">{item.attempts}</span></span>}
                {item.nextAttemptAt && <span>Próximo intento: <span className="text-text-secondary">{new Date(item.nextAttemptAt).toLocaleString('es-AR')}</span></span>}
                {item.id && <span className="break-all">Ref. {item.id}</span>}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link to={item.action.href} className={`${actionBase} border border-border text-text-primary hover:border-border-strong hover:bg-surface-hover`}>
                {item.action.label}
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              {item.type !== 'notification' && (
                <button type="button" onClick={() => onAssign(item)} className={`${actionBase} text-text-secondary hover:bg-surface-hover hover:text-text-primary`}>
                  <UserCog size={16} aria-hidden="true" />
                  Asignar responsable / prioridad
                </button>
              )}
            </div>

            {item.action.instruction && <p className="mt-3 text-sm text-text-secondary">{item.action.instruction}</p>}
          </li>
        );
      })}
    </ul>
  );
}
