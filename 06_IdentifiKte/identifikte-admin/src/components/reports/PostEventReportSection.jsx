import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, FileText, RefreshCw } from 'lucide-react';
import api from '../../services/api';
import { Button } from '../ui/Button';
import PageErrorBanner from '../PageErrorBanner';
import { EmptyState } from '../ui/EmptyState';
import { PageLoader } from '../ui/PageLoader';

const errorMessage = (error, fallback) => error?.response?.data?.error?.message || error?.response?.data?.message || fallback;

export default function PostEventReportSection({ eventId }) {
  const [readiness, setReadiness] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [workflow, setWorkflow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [readinessResponse, snapshotsResponse, workflowResponse] = await Promise.all([
        api.get(`/api/events/${eventId}/post-event-report/readiness`),
        api.get(`/api/events/${eventId}/post-event-report/snapshots`),
        api.get(`/api/events/${eventId}/post-event-report/workflow`),
      ]);
      setReadiness(readinessResponse.data?.data || null);
      setSnapshot(snapshotsResponse.data?.data?.snapshots?.[0] || null);
      setWorkflow(workflowResponse.data?.data?.workflow || null);
    } catch (loadError) {
      setError(errorMessage(loadError, 'No pudimos cargar el estado del informe post-evento.'));
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);

  const generate = async () => {
    setGenerating(true);
    setError('');
    try {
      const response = await api.post(`/api/events/${eventId}/post-event-report/snapshots`, {});
      setSnapshot(response.data?.data?.snapshot || null);
      await load();
    } catch (generationError) {
      setError(errorMessage(generationError, 'No pudimos generar el informe post-evento.'));
    } finally {
      setGenerating(false);
    }
  };

  if (loading) return <PageLoader text="Cargando informe post-evento..." />;
  if (error && !readiness) return <PageErrorBanner message={error} onRetry={load} />;

  const ready = readiness?.readiness?.status === 'READY';
  const workflowWaiting = workflow && !['READY_TO_SEND', 'FAILED', 'CANCELLED'].includes(workflow.status);
  return (
    <section className="space-y-6" aria-labelledby="post-event-report-title">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-primary">Informe final</p>
          <h1 id="post-event-report-title" className="mt-2 text-2xl font-bold text-text-primary">Informe post-evento</h1>
          <p className="mt-1 max-w-2xl text-sm text-text-secondary">Un reporte histórico generado desde una fotografía inmutable de los datos del evento.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={load}><RefreshCw size={15} />Actualizar</Button>
      </header>
      {error && <PageErrorBanner message={error} onRetry={load} />}
      {!ready && !snapshot ? (
        <EmptyState compact icon={FileText} title={workflowWaiting ? 'Preparando informe post-evento' : 'El informe todavía no está listo'} message={workflowWaiting ? 'La generación continuará automáticamente cuando se consoliden los datos necesarios.' : readiness?.readiness?.reason === 'EVENT_NOT_FINISHED' ? 'Podrás generarlo cuando finalice el evento.' : 'El resumen operacional todavía debe consolidarse.'} />
      ) : snapshot ? (
        <section className="rounded-xl border border-border bg-surface p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Informe post-evento listo</p>
              <h2 className="mt-2 text-xl font-bold text-text-primary">Versión {snapshot.snapshotVersion}</h2>
              <p className="mt-1 text-sm text-text-secondary">Generado {new Date(snapshot.finalizedAt || snapshot.createdAt).toLocaleString('es-AR')} · Calidad {snapshot.qualityStatus === 'PARTIAL' ? 'parcial' : 'completa'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-border bg-input-background px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover" href={`/api/events/${eventId}/post-event-report/snapshots/${snapshot.id}/preview`} target="_blank" rel="noreferrer"><Eye size={15} />Ver</a>
              <a className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-border bg-input-background px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover" href={`/api/events/${eventId}/post-event-report/snapshots/${snapshot.id}/download`}><Download size={15} />Descargar HTML</a>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-border bg-surface p-6">
          <div className="flex items-start gap-4"><FileText className="mt-1 text-brand-primary" size={24} /><div><h2 className="text-lg font-bold text-text-primary">Listo para generar</h2><p className="mt-1 text-sm text-text-secondary">La información del evento está preparada para crear la primera versión histórica.</p><Button className="mt-5" size="sm" onClick={generate} disabled={generating}>{generating ? 'Generando...' : 'Generar informe'}</Button></div></div>
        </section>
      )}
    </section>
  );
}
