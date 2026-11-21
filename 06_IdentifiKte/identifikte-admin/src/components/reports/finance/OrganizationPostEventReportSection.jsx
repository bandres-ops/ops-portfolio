import { useOrganizationFeatureEntitlement } from '../../../hooks/useOrganizationFeatureEntitlement';
import { FEATURE_CODES } from '../../../services/featureEntitlementService';
import { useMemo } from 'react';
import { useState } from 'react';
import { useEffect } from 'react';
import { PageLoader } from '../../ui/PageLoader';
import PageErrorBanner from '../../PageErrorBanner';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/EmptyState';
import PostEventReportSection from '../PostEventReportSection';
export default function OrganizationPostEventReportSection({ report }) {
  const { status, allowed, retry } = useOrganizationFeatureEntitlement(FEATURE_CODES.ADVANCED_ANALYTICS);
  const eligibleEvents = useMemo(
    () =>
      (report?.events || []).filter((event) =>
        ['finished', 'completed'].includes(String(event.eventStatus || event.status || '').toLowerCase())
      ),
    [report]
  );
  const [selectedEventId, setSelectedEventId] = useState('');

  useEffect(() => {
    if (!eligibleEvents.some((event) => event.eventId === selectedEventId))
      setSelectedEventId(eligibleEvents[0]?.eventId || '');
  }, [eligibleEvents, selectedEventId]);

  if (status === 'loading')
    return (
      <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-surface">
        <PageLoader text="Verificando acceso..." />
      </div>
    );
  if (status === 'error')
    return <PageErrorBanner message="No pudimos verificar el acceso al informe final." onRetry={retry} />;
  if (!allowed)
    return (
      <section className="rounded-2xl border border-border bg-surface p-8 text-center">
        <h2 className="text-xl font-bold text-text-primary">Informe final</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-text-secondary">
          El informe final está disponible en Pro con Analíticas avanzadas.
        </p>
        <Button
          className="mt-5"
          onClick={() => {
            window.location.href = '/settings/billing';
          }}
        >
          Conocer Pro
        </Button>
      </section>
    );
  if (!eligibleEvents.length)
    return (
      <EmptyState
        title={
          report?.events?.length
            ? 'Todavía no hay informes finales disponibles'
            : 'Aún no hay eventos disponibles'
        }
        message={
          report?.events?.length
            ? 'Cuando finalice un evento, vas a poder consultar su informe final desde acá.'
            : 'Aún no hay eventos disponibles para generar un informe final.'
        }
      />
    );

  return (
    <div className="space-y-5">
      {eligibleEvents.length > 1 && (
        <label className="block max-w-xl text-xs font-bold uppercase tracking-wide text-text-muted">
          Evento del informe
          <select
            value={selectedEventId}
            onChange={(event) => setSelectedEventId(event.target.value)}
            className="mt-2 block w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm font-medium normal-case tracking-normal text-text-primary"
          >
            {eligibleEvents.map((event) => (
              <option key={event.eventId} value={event.eventId}>
                {event.eventName}
                {event.eventDate ? ` · ${new Date(event.eventDate).toLocaleDateString('es-AR')}` : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {selectedEventId ? (
        <PostEventReportSection eventId={selectedEventId} />
      ) : (
        <EmptyState
          title="Seleccioná un evento"
          message="Elegí un evento finalizado para consultar su informe."
        />
      )}
    </div>
  );
}
