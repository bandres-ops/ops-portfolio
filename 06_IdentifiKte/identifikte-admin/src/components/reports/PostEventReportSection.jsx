import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, Download, Eye, FileText, History, Mail, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { useConfirm } from '../../context/ConfirmContext';
import { Button } from '../ui/Button';
import PageErrorBanner from '../PageErrorBanner';
import { EmptyState } from '../ui/EmptyState';
import { PageLoader } from '../ui/PageLoader';
import { formatFinanceAmount } from '../../utils/financeMoney';

const errorMessage = (error, fallback) => error?.response?.data?.error?.message || error?.response?.data?.message || fallback;
const formatDate = (value) => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const formatNumber = (value) => Number.isFinite(Number(value)) ? new Intl.NumberFormat('es-AR').format(Number(value)) : '—';
const formatPercent = (value) => Number.isFinite(Number(value)) ? new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 1 }).format(Number(value)) : '—';

const workflowCopy = {
  WAITING_FOR_SETTLEMENT: ['Esperando consolidación', 'El informe se generará cuando finalice el período de cierre del evento.', Clock3],
  WAITING_FOR_DATA: ['Esperando datos finales', 'Estamos terminando de consolidar los datos del evento.', Clock3],
  WAITING_FOR_OPERATIONAL_SUMMARY: ['Consolidando operación', 'Estamos terminando de procesar la analítica operacional.', Clock3],
  COMPILING: ['Generando informe', 'Estamos generando el informe final con los datos consolidados.', Clock3],
  READY_TO_SEND: ['Informe final listo', 'El informe consolidado está disponible para revisar y descargar.', CheckCircle2],
  READY: ['Informe listo para generar', 'La información está consolidada y la generación automática continuará en segundo plano.', Clock3],
  FAILED: ['No se pudo generar el informe', 'Podés reintentar la generación autorizada del informe.', AlertTriangle],
  CANCELLED: ['Informe no disponible', 'La generación automática no está disponible para este evento.', ShieldAlert],
};

const deliveryCopy = {
  PENDING: ['Pendiente de envío', 'neutral'], SENDING: ['Enviando', 'info'], SENT: ['Enviado', 'success'], DELIVERED: ['Entregado', 'success'],
  RETRYING: ['Reintentando envío', 'warning'], FAILED: ['No se pudo enviar', 'danger'], DEAD: ['No se pudo enviar', 'danger'],
  BLOCKED_NO_RECIPIENT: ['Sin destinatario configurado', 'warning'], CANCELLED: ['Envío cancelado', 'neutral'],
};
const recipientStatusCopy = {
  PENDING: 'Pendiente de envío', QUEUED: 'En espera de envío', SENDING: 'Enviando', SENT: 'Enviado',
  DELIVERED: 'Entregado', RETRYING: 'Reintentando envío', FAILED: 'No se pudo enviar', DEAD: 'No se pudo enviar',
  CANCELLED: 'Envío cancelado',
};
const ACTIVE_WORKFLOW_STATUSES = new Set(['PENDING', 'WAITING_FOR_SETTLEMENT', 'WAITING_FOR_DATA', 'WAITING_FOR_OPERATIONAL_SUMMARY', 'COMPILING', 'GENERATING_REPORT', 'RETRYING']);

function StatusBadge({ children, tone = 'neutral' }) {
  const tones = { success: 'bg-brand-primary/10 text-brand-primary', warning: 'bg-amber-400/10 text-amber-300', danger: 'bg-red-400/10 text-red-300', info: 'bg-sky-400/10 text-sky-300', neutral: 'bg-input-background text-text-secondary' };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone] || tones.neutral}`}>{children}</span>;
}

function Metric({ label, value, hint }) {
  return <div className="min-w-0 py-2"><p className="text-xs text-text-muted">{label}</p><p className="mt-1 break-words text-xl font-bold text-text-primary">{value}</p>{hint && <p className="mt-1 text-xs leading-5 text-text-secondary">{hint}</p>}</div>;
}

export function reportMetrics(snapshot) {
  const report = snapshot?.report || {}; const finance = report.finance || {}; const currencies = finance.currencies || [];
  const netSales = currencies.map((item) => item.ticketSalesNetMinor == null
    ? `No informado · ${item.currency || 'Moneda no registrada'}`
    : formatFinanceAmount(Number(item.ticketSalesNetMinor) / 100, item.currency)).join(' / ');
  const negativeNet = currencies.some((item) => Number(item.ticketSalesNetMinor) < 0);
  const netSalesHint = [
    finance.status === 'PARTIAL' ? 'Datos parciales; el importe registrado no está conciliado como total final.' : null,
    finance.quality?.includes('LEDGER_SALES_ORIGIN_MISSING') ? 'Hay devoluciones o contracargos sin una venta de origen registrada.' : null,
    finance.quality?.includes('LEDGER_REGISTRATION_MISMATCH') ? 'Los importes del libro contable difieren de la comparación independiente con las inscripciones.' : null,
    finance.quality?.includes('REGISTRATION_COMPARISON_UNAVAILABLE') ? 'No está disponible una fuente independiente para verificar los importes del libro.' : null,
    negativeNet ? 'Las devoluciones, cancelaciones o contracargos superan las ventas brutas en al menos una moneda.' : null,
    finance.reason === 'FREE_EVENT' ? 'No aplica a eventos gratuitos' : null,
  ].filter(Boolean).join(' · ') || null;
  return [
    { label: 'Inscripciones', value: formatNumber(report.registration?.eligible) },
    { label: 'Asistencia', value: formatNumber(report.attendance?.uniqueCheckedInRegistrations), hint: formatPercent(report.attendance?.attendanceRate) },
    { label: 'Check-in pico', value: formatNumber(report.attendance?.checkinPeak?.peakCount), hint: `${report.attendance?.checkinPeak?.bucketMinutes || 15} min` },
    { label: finance.status === 'PARTIAL' ? 'Neto del libro (parcial)' : 'Ventas netas del libro', value: netSales || '—', hint: netSalesHint },
    { label: 'GPS', value: formatPercent(report.operations?.summary?.gps?.gpsUptimeRatio) },
    { label: 'Puntos de control', value: formatPercent(report.operations?.summary?.checkpoints?.completionRatio) },
    { label: 'Incidentes', value: formatNumber(report.operations?.summary?.incidents?.total) },
  ];
}

export function reportFinanceDetails(snapshot) {
  const finance = snapshot?.report?.finance || {};
  return (finance.currencies || []).map((item) => ({
    currency: item.currency || 'ARS',
    netAfterPlatformFeeMinor: item.ticketSalesNetMinor == null || item.platformFeesChargedMinor == null
      ? null
      : Number(item.ticketSalesNetMinor) - Number(item.platformFeesChargedMinor),
    rows: [
      ['Ventas brutas registradas en el libro', item.ticketSalesGrossMinor],
      ['Reembolsos registrados en el libro', item.refundsMinor],
      ['Cancelaciones registradas en el libro', item.cancellationsMinor],
      ['Contracargos registrados en el libro', item.chargebacksMinor],
      ['Ventas netas registradas en el libro', item.ticketSalesNetMinor],
      ['Comisiones IdentifiKte registradas', item.platformFeesChargedMinor],
      ['Neto estimado después de comisión IdentifiKte', item.ticketSalesNetMinor == null || item.platformFeesChargedMinor == null ? null : Number(item.ticketSalesNetMinor) - Number(item.platformFeesChargedMinor)],
    ],
    registrationComparison: item.registrationComparison || null,
  }));
}

function DeliveryDetail({ delivery, onResend, onLoadDetail, resending }) {
  const [expanded, setExpanded] = useState(false); const [detail, setDetail] = useState(null); const [historyLoading, setHistoryLoading] = useState(false); const [historyError, setHistoryError] = useState(''); if (!delivery) return null;
  const visibleDelivery = detail || delivery; const [label, tone] = deliveryCopy[visibleDelivery.status] || ['Estado de envío', 'neutral'];
  const loadHistory = async () => {
    if (!onLoadDetail) return;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const result = await onLoadDetail(delivery.id);
      if (!result) throw new Error('No se recibió el historial de entrega.');
      setDetail(result);
    } catch (loadError) {
      setHistoryError(errorMessage(loadError, 'No pudimos cargar el historial de entrega.'));
    } finally {
      setHistoryLoading(false);
    }
  };
  const toggleHistory = () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !detail) void loadHistory();
  };
  return <section className="rounded-2xl border border-border bg-surface p-5" aria-labelledby="delivery-title">
    <div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-start gap-3"><div className="rounded-xl bg-brand-primary/10 p-2.5 text-brand-primary"><Mail size={20} /></div><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Entrega</p><h2 id="delivery-title" className="mt-1 text-lg font-bold text-text-primary">{label}</h2><p className="mt-1 text-sm text-text-secondary">{visibleDelivery.recipientCount || 0} destinatario{visibleDelivery.recipientCount === 1 ? '' : 's'} · {visibleDelivery.attemptHistoryAvailable === false ? 'historial detallado no disponible' : `${visibleDelivery.attemptCount || 0} intento${visibleDelivery.attemptCount === 1 ? '' : 's'} registrado${visibleDelivery.attemptCount === 1 ? '' : 's'}`}</p>{visibleDelivery.attemptHistoryAvailable === false && <p className="mt-1 max-w-xl text-xs text-amber-200">El resumen histórico registra {visibleDelivery.summaryAttemptCount || 0} intento{visibleDelivery.summaryAttemptCount === 1 ? '' : 's'}, pero no hay un historial detallado verificable.</p>}</div></div><div className="flex flex-wrap gap-2"><Button variant="secondary" size="compact" onClick={toggleHistory}><History size={14} />{expanded ? 'Ocultar historial' : 'Ver historial'}</Button><Button variant="primary" size="compact" onClick={onResend} disabled={resending}>{resending ? 'Reenviando...' : 'Reenviar informe'}</Button></div></div>
    <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3"><div><p className="text-xs text-text-muted">Creado</p><p className="mt-1 text-text-primary">{formatDate(visibleDelivery.createdAt)}</p></div><div><p className="text-xs text-text-muted">Última actualización</p><p className="mt-1 text-text-primary">{formatDate(visibleDelivery.sentAt || visibleDelivery.failedAt || visibleDelivery.createdAt)}</p></div><div><p className="text-xs text-text-muted">Resultado</p><div className="mt-1"><StatusBadge tone={tone}>{label}</StatusBadge></div></div></div>
    {visibleDelivery.status === 'BLOCKED_NO_RECIPIENT' && <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-sm text-amber-100">No hay un destinatario configurado para recibir el informe. <Link className="font-semibold text-amber-300 underline" to={`/event/${visibleDelivery.eventId}/settings`}>Configurar contacto</Link></div>}
    {visibleDelivery.lastErrorCode && visibleDelivery.status !== 'BLOCKED_NO_RECIPIENT' && <div className="mt-4 rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-100">No se pudo enviar por correo. El informe sigue disponible para ver y descargar.</div>}
    {expanded && <div className="mt-5 space-y-4 border-t border-border pt-4"><div><p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-text-muted">Destinatarios</p><div className="space-y-2">{(visibleDelivery.recipients || []).map((recipient) => <div key={recipient.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-background px-3 py-2 text-sm"><span className="text-text-primary">{recipient.displayName || recipient.email}</span><span className="text-text-secondary">{recipient.email} · {recipientStatusCopy[recipient.status] || 'En seguimiento'}</span></div>)}</div></div><div><p className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-text-muted">Intentos</p>{historyLoading ? <p role="status" className="text-sm text-text-secondary">Cargando historial…</p> : historyError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 text-sm text-danger"><span>{historyError}</span><Button variant="secondary" size="compact" onClick={() => void loadHistory()} disabled={historyLoading}>Reintentar</Button></div> : visibleDelivery.attemptHistoryAvailable === false ? <p className="text-sm text-amber-200">El resumen histórico registra {visibleDelivery.summaryAttemptCount || 0} intento{visibleDelivery.summaryAttemptCount === 1 ? '' : 's'}, pero no hay un historial detallado verificable.</p> : (visibleDelivery.attempts || []).length ? <div className="space-y-2">{visibleDelivery.attempts.map((attempt) => <div key={attempt.id} className="rounded-lg bg-background px-3 py-2 text-sm"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold text-text-primary">Intento {attempt.attemptNumber}</span><span className="text-text-secondary">{formatDate(attempt.startedAt)}</span></div><p className="mt-1 text-text-secondary">{attempt.status === 'SENT' ? 'Enviado' : attempt.safeErrorCode ? 'Error temporal o del proveedor' : 'Procesando'}</p></div>)}</div> : <p className="text-sm text-text-secondary">No hay intentos registrados para esta entrega.</p>}</div></div>}
  </section>;
}

export default function PostEventReportSection({ eventId }) {
  const confirm = useConfirm();
  const [readiness, setReadiness] = useState(null); const [snapshot, setSnapshot] = useState(null); const [snapshots, setSnapshots] = useState([]); const [workflow, setWorkflow] = useState(null); const [deliveries, setDeliveries] = useState([]); const [loading, setLoading] = useState(true); const [retryingGeneration, setRetryingGeneration] = useState(false); const [resending, setResending] = useState(false); const [updatingSnapshot, setUpdatingSnapshot] = useState(false); const [error, setError] = useState(''); const loadGenerationRef = useRef(0);
  const load = useCallback(async ({ silent = false } = {}) => { const requestId = ++loadGenerationRef.current; if (!silent) setLoading(true); setError(''); try { const [readinessResponse, snapshotsResponse, workflowResponse, deliveriesResponse] = await Promise.all([api.get(`/api/events/${eventId}/post-event-report/readiness`), api.get(`/api/events/${eventId}/post-event-report/snapshots`), api.get(`/api/events/${eventId}/post-event-report/workflow`), api.get(`/api/events/${eventId}/post-event-report/deliveries`)]); const nextSnapshots = snapshotsResponse.data?.data?.snapshots || []; const nextSnapshot = nextSnapshots[0] || null; const snapshotResponse = nextSnapshot ? await api.get(`/api/events/${eventId}/post-event-report/snapshots/${nextSnapshot.id}`) : null; if (requestId !== loadGenerationRef.current) return; setReadiness(readinessResponse.data?.data || null); setSnapshots(nextSnapshots); setSnapshot(snapshotResponse?.data?.data?.snapshot || null); setWorkflow(workflowResponse.data?.data?.workflow || null); setDeliveries(deliveriesResponse.data?.data?.deliveries || []); } catch (loadError) { if (requestId === loadGenerationRef.current) setError(errorMessage(loadError, 'No pudimos cargar el informe final.')); } finally { if (requestId === loadGenerationRef.current && !silent) setLoading(false); } }, [eventId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!ACTIVE_WORKFLOW_STATUSES.has(workflow?.status)) return undefined;
    const timer = window.setInterval(() => { void load({ silent: true }); }, 30_000);
    return () => window.clearInterval(timer);
  }, [workflow?.status, load]);
  const retryGeneration = async () => { setRetryingGeneration(true); setError(''); try { await api.post(`/api/events/${eventId}/post-event-report/workflow/retry`, {}); await load(); } catch (generationError) { setError(errorMessage(generationError, 'No pudimos reintentar la generación del informe.')); } finally { setRetryingGeneration(false); } };
  const updateSnapshot = async () => { setUpdatingSnapshot(true); setError(''); try { await api.post(`/api/events/${eventId}/post-event-report/snapshots`, { force: true }); await load(); } catch (generationError) { setError(errorMessage(generationError, 'No pudimos actualizar el informe con los datos financieros conciliados.')); } finally { setUpdatingSnapshot(false); } };
  const resend = async (delivery) => { if (!delivery) return; if (!(await confirm({ title: 'Reenviar informe', description: `Se reenviará la versión ${delivery.deliveryVersion} del informe a los destinatarios actuales. No se generará una nueva versión.`, confirmLabel: 'Reenviar' }))) return; setResending(true); setError(''); try { await api.post(`/api/events/${eventId}/post-event-report/deliveries/${delivery.id}/resend`); await load(); } catch (resendError) { setError(errorMessage(resendError, 'No pudimos reenviar el informe.')); } finally { setResending(false); } };
  const loadDeliveryDetail = async (deliveryId) => { const response = await api.get(`/api/events/${eventId}/post-event-report/deliveries/${deliveryId}`); return response.data?.data?.delivery || null; };
  const currentDelivery = deliveries[0] || null; const latestSent = deliveries.find((delivery) => ['SENT', 'DELIVERED'].includes(delivery.status)); const currentStatus = snapshot ? ['Informe final listo', 'El snapshot actual está disponible para revisar.', CheckCircle2] : (workflowCopy[workflow?.status] || workflowCopy[readiness?.readiness?.status] || ['Informe no disponible', 'El estado del informe todavía no está disponible.', FileText]); const StatusIcon = currentStatus[2] || FileText; const metrics = useMemo(() => reportMetrics(snapshot), [snapshot]); const financeDetails = useMemo(() => reportFinanceDetails(snapshot), [snapshot]); const qualityPartial = snapshot?.qualityStatus === 'PARTIAL' || snapshot?.report?.finance?.status === 'PARTIAL';
  if (loading) return <PageLoader text="Preparando informe final…" detail="Consolidando resultados del evento." variant="chart" />; if (error && !readiness) return <PageErrorBanner message={error} onRetry={load} />;
  return <section className="space-y-5" aria-labelledby="post-event-report-title"><header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5"><div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-primary">Informe final</p><h1 id="post-event-report-title" className="mt-2 text-2xl font-bold text-text-primary">Resumen consolidado del evento</h1><p className="mt-1 max-w-2xl text-sm text-text-secondary">El informe se genera automáticamente cuando termina el evento y sus datos quedan consolidados.</p></div><Button variant="secondary" size="sm" onClick={updateSnapshot} disabled={updatingSnapshot}><RefreshCw size={15} />{updatingSnapshot ? 'Actualizando…' : 'Actualizar informe'}</Button></header>
    {error && <PageErrorBanner message={error} onRetry={load} />}
    <section className="rounded-2xl border border-border bg-surface p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex items-start gap-3"><div className={`rounded-xl p-3 ${snapshot ? 'bg-brand-primary/10 text-brand-primary' : 'bg-input-background text-text-secondary'}`}><StatusIcon size={22} /></div><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-text-primary">{currentStatus[0]}</h2>{snapshot && <StatusBadge tone={qualityPartial ? 'warning' : 'success'}>{qualityPartial ? 'Datos parciales' : 'Datos consolidados'}</StatusBadge>}</div><p className="mt-1 text-sm text-text-secondary">{currentStatus[1]}</p>{snapshot && <p className="mt-2 text-xs text-text-muted">Versión {snapshot.snapshotVersion} · Consolidado {formatDate(snapshot.finalizedAt || snapshot.createdAt)}</p>}</div></div><div className="flex flex-wrap gap-2">{snapshot && <><a className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-border bg-input-background px-3 text-xs font-semibold text-text-primary hover:bg-surface-hover" href={`/api/events/${eventId}/post-event-report/snapshots/${snapshot.id}/preview`} target="_blank" rel="noreferrer"><Eye size={14} />Ver informe</a><a className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-border bg-input-background px-3 text-xs font-semibold text-text-primary hover:bg-surface-hover" href={`/api/events/${eventId}/post-event-report/snapshots/${snapshot.id}/download`}><Download size={14} />Descargar</a></>}</div></div>{!snapshot && workflow?.status === 'FAILED' && <Button className="mt-4" size="sm" onClick={retryGeneration} disabled={retryingGeneration}>{retryingGeneration ? 'Reintentando...' : 'Reintentar generación'}</Button>}</section>
    {snapshot && <section className="rounded-2xl border border-border bg-surface p-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary">Resumen del informe actual</p><h2 className="mt-1 text-lg font-bold text-text-primary">{snapshot.event?.name || 'Evento'}</h2></div>{qualityPartial && <p className="text-xs text-amber-200">Algunas secciones todavía contienen datos parciales.</p>}</div><div className="mt-4 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">{metrics.map((metric) => <Metric key={metric.label} {...metric} />)}</div></section>}
    {snapshot && financeDetails.length > 0 && <section className="rounded-2xl border border-border bg-surface p-5"><div><h2 className="text-lg font-bold text-text-primary">Detalle financiero</h2><p className="mt-1 text-sm text-text-secondary">Las cifras principales provienen del libro contable. La comparación con inscripciones se presenta por separado; no se suman ambas fuentes.</p></div><div className="mt-4 divide-y divide-border">{financeDetails.map((group) => <div key={group.currency} className="py-4 first:pt-0 last:pb-0"><h3 className="mb-3 text-sm font-bold text-text-primary">{group.currency}</h3><dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">{group.rows.map(([label, minor]) => <div key={label}><dt className="text-xs text-text-muted">{label}</dt><dd className="mt-1 font-semibold text-text-primary">{minor == null ? 'No informado' : formatFinanceAmount(Number(minor) / 100, group.currency)}</dd></div>)}</dl>{group.registrationComparison && <div className="mt-5 border-t border-border-subtle pt-4"><p className="text-xs font-bold uppercase tracking-wide text-text-secondary">Comparación independiente con inscripciones · {group.registrationComparison.status === 'MATCHED' ? 'coincide' : 'diferencia detectada'}</p><dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">{[['Ventas brutas según inscripciones', group.registrationComparison.registrationSalesGrossMinor], ['Reembolsos según inscripciones', group.registrationComparison.registrationRefundsMinor], ['Cancelaciones según inscripciones', group.registrationComparison.registrationCancellationsMinor], ['Contracargos según inscripciones', group.registrationComparison.registrationChargebacksMinor], ['Neto calculado desde inscripciones', group.registrationComparison.registrationSalesNetMinor], ['Diferencia de ventas brutas (libro − inscripciones)', group.registrationComparison.differencesMinor.salesGross], ['Diferencia de reembolsos (libro − inscripciones)', group.registrationComparison.differencesMinor.refunds], ['Diferencia de cancelaciones (libro − inscripciones)', group.registrationComparison.differencesMinor.cancellations], ['Diferencia de contracargos (libro − inscripciones)', group.registrationComparison.differencesMinor.chargebacks]].map(([label, minor]) => <div key={label}><dt className="text-xs text-text-muted">{label}</dt><dd className="mt-1 font-semibold text-text-primary">{formatFinanceAmount(Number(minor) / 100, group.currency)}</dd></div>)}</dl></div>}</div>)}</div></section>}
    {currentDelivery && <DeliveryDetail delivery={currentDelivery} onLoadDetail={loadDeliveryDetail} onResend={() => resend(currentDelivery)} resending={resending} />}
    {!currentDelivery && snapshot && <section className="rounded-2xl border border-border bg-surface p-5"><div className="flex items-start gap-3"><Send className="mt-0.5 text-brand-primary" size={19} /><div><h2 className="font-bold text-text-primary">Entrega por correo</h2><p className="mt-1 text-sm text-text-secondary">El informe está listo. La entrega automática todavía no tiene historial.</p></div></div></section>}
    {latestSent && currentDelivery?.id !== latestSent.id && <section className="rounded-2xl border border-border bg-surface p-5 text-sm text-text-secondary">Última versión enviada: <strong className="text-text-primary">v{latestSent.deliveryVersion}</strong> · {formatDate(latestSent.sentAt)}. La versión actual puede ser diferente.</section>}
    {snapshots.length > 1 && <section className="rounded-2xl border border-border bg-surface p-5"><div className="flex items-center gap-2"><History size={17} className="text-brand-primary" /><h2 className="font-bold text-text-primary">Versiones anteriores</h2></div><div className="mt-3 divide-y divide-border">{snapshots.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><span className="font-semibold text-text-primary">Versión {item.snapshotVersion}</span>{item.id === snapshot?.id && <span className="ml-2"><StatusBadge tone="success">Actual</StatusBadge></span>}<p className="mt-1 text-xs text-text-secondary">{formatDate(item.finalizedAt || item.createdAt)} · {item.qualityStatus === 'PARTIAL' ? 'Datos parciales' : 'Datos consolidados'}</p></div><div className="flex gap-2"><a className="text-xs font-semibold text-brand-primary hover:underline" href={`/api/events/${eventId}/post-event-report/snapshots/${item.id}/preview`} target="_blank" rel="noreferrer">Ver</a><a className="text-xs font-semibold text-brand-primary hover:underline" href={`/api/events/${eventId}/post-event-report/snapshots/${item.id}/download`}>Descargar</a></div></div>)}</div></section>}
    {snapshot?.qualityMetadata?.sections && <details className="rounded-2xl border border-border bg-surface p-5"><summary className="cursor-pointer font-bold text-text-primary">Calidad de datos</summary><div className="mt-3 grid gap-2 text-sm text-text-secondary sm:grid-cols-2">{Object.entries(snapshot.qualityMetadata.sections).map(([key, value]) => <div key={key} className="rounded-lg bg-background px-3 py-2"><span className="capitalize text-text-primary">{key}</span>: {value === 'COMPLETE' ? 'Completo' : value === 'PARTIAL' ? 'Parcial' : 'Pendiente'}</div>)}</div></details>}
    {!snapshot && !workflow && <EmptyState compact icon={FileText} title="El informe todavía no está disponible" message="Podrás verlo cuando finalice el evento y se consoliden sus datos." />}
  </section>;
}
