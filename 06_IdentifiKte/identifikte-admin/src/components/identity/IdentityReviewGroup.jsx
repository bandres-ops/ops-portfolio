import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';

export default function IdentityReviewGroup({ group, onReview }) {
  const conflict = group.kind === 'document_conflict';
  return (
    <section className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6">
      <h2 className="text-lg font-bold tracking-[-0.015em] text-text-primary">{conflict ? 'DNI distintos en un mismo perfil' : 'Posible duplicado por documento'}</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-text-secondary">{conflict ? 'La emisión y la impresión quedan bloqueadas para este perfil. Corregí los datos de origen o revisá la vinculación protegida desde la inscripción.' : 'Compartir un documento es una señal para revisar, no una prueba de que sean la misma persona. No se fusionará ningún perfil automáticamente.'}</p>
      {group.reviewedAt && <p className="mt-2 text-sm font-medium text-brand-text">Revisado como personas distintas · {new Date(group.reviewedAt).toLocaleString('es-AR')}</p>}

      <div className="mt-5 space-y-5">
        {group.entities.map((entity) => (
          <div key={entity.id} className="border-t border-border-subtle pt-5 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-semibold text-text-primary">{entity.name}</h3>
              {entity.profileId && <Link to={`/participants?profileId=${entity.profileId}`} className="text-sm font-medium text-brand-text hover:underline">Ver perfil y datos del carnet</Link>}
            </div>
            {entity.cardDocument && <p className="mt-1 text-sm text-text-secondary">DNI guardado para el carnet: <span className="table-number text-text-primary">{entity.cardDocument}</span></p>}
            <ul className="mt-3 space-y-2 text-sm">
              {entity.registrations.map((registration) => (
                <li key={registration.id} className="rounded-lg bg-surface-sunken px-3 py-2.5">
                  <p className="text-text-secondary">{registration.name} · DNI: <span className="table-number text-text-primary">{registration.document || 'Sin documento'}</span> · {registration.eventName}</p>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                    <Link to={`/event/${registration.eventId}`} className="font-medium text-brand-text hover:underline">Revisar inscripción / vinculación</Link>
                    <button type="button" className="font-medium text-text-secondary underline-offset-2 hover:text-text-primary hover:underline" onClick={() => onReview({ registration })}>Corregir DNI</button>
                  </div>
                </li>
              ))}
            </ul>
            {entity.registrationCount > entity.registrations.length && <p className="mt-2 text-sm text-warning">Se muestran las primeras {entity.registrations.length} de {entity.registrationCount} inscripciones.</p>}
          </div>
        ))}
      </div>

      {group.truncated && <p className="mt-4 text-sm text-warning">Este caso tiene más datos de los que se muestran. Revisá los perfiles completos; no se permite descartarlo desde esta vista parcial.</p>}
      {!conflict && !group.reviewedAt && (
        <Button variant="outline" size="compact" className="mt-5" disabled={!group.canConfirmDistinct} onClick={() => onReview({ group })}>
          Revisé el caso: son personas distintas
        </Button>
      )}
    </section>
  );
}
