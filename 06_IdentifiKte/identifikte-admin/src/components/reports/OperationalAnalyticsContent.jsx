import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock3, RefreshCw, Route, ShieldAlert, Users, Zap } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import PageErrorBanner from '../PageErrorBanner';
import { PageLoader } from '../ui/PageLoader';

const TABS = [
  { id: 'summary', label: 'Resumen' },
  { id: 'staff', label: 'Staff' },
  { id: 'checkpoints', label: 'Checkpoints' },
  { id: 'routes', label: 'Rutas' },
  { id: 'vehicles', label: 'Vehículos' },
  { id: 'incidents', label: 'Incidentes' },
];
const DETAIL_ENDPOINTS = { staff: 'staff', checkpoints: 'checkpoints', routes: 'routes', vehicles: 'vehicles', incidents: 'incidents' };
const numberFormat = new Intl.NumberFormat('es-AR');
const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short' });

const formatCount = (value) => value == null ? 'N/A' : numberFormat.format(value);
const formatPercent = (value) => value == null ? 'N/A' : `${Math.round(value * 100)}%`;
const formatDuration = (value) => {
  if (value == null) return 'N/A';
  const seconds = Math.max(0, Number(value));
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};
const formatDate = (value) => value ? dateFormat.format(new Date(value)) : 'N/A';
const labelFor = (value) => String(value || '').replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());

const qualityWarnings = (summary) => Object.values(summary || {}).flatMap((section) => {
  if (!section || typeof section !== 'object' || !Array.isArray(section.warnings)) return [];
  return section.warnings.map((warning) => typeof warning === 'string' ? { code: warning, message: labelFor(warning) } : warning);
});

function StatusBadge({ state }) {
  const config = {
    UPCOMING: ['Preparación', 'border-sky-400/20 bg-sky-400/10 text-sky-200'],
    PROVISIONAL: ['Datos provisionales', 'border-amber-400/20 bg-amber-400/10 text-amber-200'],
    FINAL: ['Datos finales', 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200'],
    FINALIZING: ['Consolidando', 'border-sky-400/20 bg-sky-400/10 text-sky-200'],
    FINALIZATION_FAILED: ['Consolidación fallida', 'border-red-400/20 bg-red-400/10 text-red-200'],
    READY_TO_FINALIZE: ['Listo para consolidar', 'border-amber-400/20 bg-amber-400/10 text-amber-200'],
  }[state] || ['Sin estado', 'border-border bg-input-background text-text-secondary'];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${config[1]}`}>{config[0]}</span>;
}

function Explainability({ definition, context }) {
  return <details className="mt-3 text-xs text-text-secondary">
    <summary className="cursor-pointer select-none text-text-muted hover:text-text-primary">¿Qué mide?</summary>
    <p className="mt-2 leading-relaxed">{definition}</p>
    {context && <p className="mt-1 text-text-muted">Contexto: {context}</p>}
  </details>;
}

function Metric({ icon: Icon, label, value, context, definition, tone = 'text-text-primary' }) {
  return <article className="min-w-0 border-r border-border px-4 py-4 first:pl-0 last:border-r-0 last:pr-0 sm:px-5">
    <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted"><Icon size={14} />{label}</div>
    <div className={`mt-2 text-2xl font-bold ${tone}`}>{value}</div>
    {context && <p className="mt-1 text-xs text-text-secondary">{context}</p>}
    <Explainability definition={definition} context={context} />
  </article>;
}

function DataQuality({ warnings }) {
  if (!warnings.length) return null;
  return <div className="flex gap-3 border-l-2 border-amber-400 bg-amber-400/10 px-4 py-3 text-sm text-amber-100" role="status">
    <AlertTriangle size={18} className="mt-0.5 shrink-0" />
    <div><p className="font-semibold">Algunas métricas tienen cobertura parcial</p><ul className="mt-1 space-y-1 text-xs text-amber-100/80">{warnings.slice(0, 3).map((warning, index) => <li key={`${warning.code}-${index}`}>{warning.message || labelFor(warning.code)}</li>)}</ul></div>
  </div>;
}

const tableShell = 'overflow-hidden border-y border-border';
const tableClass = 'min-w-full text-left text-sm';
const thClass = 'whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-text-muted';
const tdClass = 'whitespace-nowrap px-4 py-3 text-text-secondary';

function DetailTable({ tab, payload }) {
  const collection = payload?.[tab] || {};
  const items = collection.items || [];
  if (!items.length) return <EmptyState compact icon={Activity} title="Sin datos para mostrar" message="Todavía no hay registros suficientes para esta vista." />;
  const columns = {
    staff: { headers: ['Staff', 'Disponibilidad', 'Actividad'], row: (item) => <><td className="px-4 py-3"><p className="font-semibold text-text-primary">{item.displayName || 'Staff'}</p><p className="text-xs text-text-muted">{item.role || 'Sin rol'}</p></td><td className={tdClass}>{formatPercent(item.availabilityRatio)}<span className="ml-2 text-xs text-text-muted">{formatDuration(item.onlineSeconds)} / {formatDuration(item.expectedSeconds)}</span></td><td className={tdClass}>{formatCount(item.onlineSessions)} sesiones</td></> },
    checkpoints: { headers: ['Checkpoint', 'Estado', 'Planificado', 'Llegada'], row: (item) => <><td className="px-4 py-3 font-semibold text-text-primary">{item.name || 'Checkpoint'}</td><td className={tdClass}>{labelFor(item.classification)}</td><td className={tdClass}>{formatDate(item.plannedAt)}</td><td className={tdClass}>{item.reachedAt ? formatDate(item.reachedAt) : 'N/A'}{item.delaySeconds != null && <span className="ml-2 text-xs text-text-muted">{formatDuration(Math.abs(item.delaySeconds))}</span>}</td></> },
    routes: { headers: ['Ruta', 'Progreso', 'Estado', 'Duración'], row: (item) => <><td className="px-4 py-3 font-semibold text-text-primary">{item.name || 'Ruta'}</td><td className={tdClass}>{formatPercent(item.progress)}</td><td className={tdClass}>{item.timingStatus ? labelFor(item.timingStatus) : item.completed ? 'Completada' : 'En curso'}</td><td className={tdClass}>{formatDuration(item.durationSeconds)}</td></> },
    vehicles: { headers: ['Vehículo', 'Disponibilidad', 'Offline', 'Detenciones'], row: (item) => <><td className="px-4 py-3 font-semibold text-text-primary">{item.label || 'Vehículo'}</td><td className={tdClass}>{formatPercent(item.uptimeRatio)}</td><td className={tdClass}>{formatCount(item.offlineEpisodes)} · {formatDuration(item.longestOfflineSeconds)}</td><td className={tdClass}>{formatCount(item.stoppedEpisodes)} · {formatDuration(item.stoppedSeconds)}</td></> },
    incidents: { headers: ['Incidente', 'Severidad', 'Estado', 'Resolución'], row: (item) => <><td className="px-4 py-3 font-semibold text-text-primary">{item.title || 'Incidente'}</td><td className={tdClass}>{labelFor(item.severity)}</td><td className={tdClass}>{labelFor(item.status)}</td><td className={tdClass}>{item.resolutionSeconds == null ? 'N/A' : formatDuration(item.resolutionSeconds)}</td></> },
  }[tab];
  return <div className={tableShell}><div className="overflow-x-auto"><table className={tableClass}><thead className="bg-input-background/60"><tr>{columns.headers.map((header) => <th key={header} className={thClass}>{header}</th>)}</tr></thead><tbody className="divide-y divide-border">{items.map((item, index) => <tr key={item.id || item.staffId || item.checkpointId || item.routeId || item.vehicleId || index} className="hover:bg-input-background/30">{columns.row(item)}</tr>)}</tbody></table></div></div>;
}

export default function OperationalAnalyticsContent({ eventId }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('operationsTab');
  const activeTab = TABS.some((tab) => tab.id === requestedTab) ? requestedTab : 'summary';
  const [summary, setSummary] = useState(null);
  const [details, setDetails] = useState({});
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [page, setPage] = useState(0);
  const [finalization, setFinalization] = useState(null);

  const loadSummary = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await api.get(`/api/events/${eventId}/operational-summary`);
      const data = response.data?.data || {};
      if (data.mode === 'SNAPSHOT') {
        const payload = data.snapshot?.payload || {};
        setSummary({ state: 'FINAL', event: payload.event || data.event, window: payload.window, ...payload.summary, finalizationStatus: 'FINALIZED' });
        setDetails(Object.fromEntries(Object.entries(payload.details || {}).map(([key, items]) => [key, { items, hasMore: false, total: items.length, offset: 0, limit: items.length }])));
        setFinalization(null);
      } else if (data.mode === 'FINALIZATION') {
        setSummary({ state: data.status, event: data.event });
        setFinalization(data);
      } else {
        setSummary(data.live || null);
        setFinalization(null);
      }
      setLastUpdated(new Date());
    }
    catch (requestError) { setError(requestError.response?.data?.error?.message || requestError.response?.data?.message || 'No pudimos cargar la analítica operacional.'); }
    finally { setLoading(false); }
  }, [eventId]);

  const loadDetail = useCallback(async (tab, offset = 0) => {
    if (!DETAIL_ENDPOINTS[tab] || summary?.state === 'UPCOMING' || summary?.finalizationStatus === 'FINALIZED') return;
    setDetailLoading(true); setError('');
    try { const response = await api.get(`/api/events/${eventId}/operational-analytics/${DETAIL_ENDPOINTS[tab]}`, { params: { limit: 50, offset } }); setDetails((current) => ({ ...current, [tab]: response.data?.data || null })); setPage(offset); }
    catch (requestError) { setError(requestError.response?.data?.error?.message || requestError.response?.data?.message || 'No pudimos cargar esta sección.'); }
    finally { setDetailLoading(false); }
  }, [eventId, summary?.state]);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { setPage(0); if (activeTab !== 'summary') loadDetail(activeTab, 0); }, [activeTab, loadDetail]);

  const warnings = useMemo(() => qualityWarnings(summary), [summary]);
  const changeTab = (tab) => { const next = new URLSearchParams(searchParams); if (tab === 'summary') next.delete('operationsTab'); else next.set('operationsTab', tab); setSearchParams(next); };
  const event = summary?.event;

  if (loading) return <PageLoader text="Actualizando reporte…" detail="Procesando la actividad operacional." variant="chart" />;
  if (error && !summary) return <PageErrorBanner message={error} onRetry={loadSummary} />;
  if (!summary) return null;

  const isUpcoming = summary.state === 'UPCOMING';
  const isFinalizationState = Boolean(finalization);
  const isFinalized = summary.finalizationStatus === 'FINALIZED';
  const currentDetail = details[activeTab];
  const collection = currentDetail?.[activeTab];
  const hasMore = Boolean(collection?.hasMore);
  return <section className="space-y-6" aria-labelledby="operational-analytics-title">
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
      <div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-primary">Reportes operativos</p><h1 id="operational-analytics-title" className="mt-2 text-2xl font-bold text-text-primary">Analítica operacional</h1><p className="mt-1 max-w-2xl text-sm text-text-secondary">Disponibilidad, cumplimiento y respuesta operativa de {event?.name || 'este evento'}.</p><div className="mt-3 flex flex-wrap items-center gap-2"><StatusBadge state={summary.state} />{event?.status && <span className="text-xs text-text-muted">{labelFor(event.status)}</span>}{lastUpdated && <span className="text-xs text-text-muted">Actualizado {lastUpdated.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</span>}</div></div>
      <div className="flex flex-wrap items-center justify-end gap-2"><Link className="rounded-lg px-3 py-2 text-xs font-semibold text-text-secondary hover:bg-input-background hover:text-text-primary" to={`/event/${eventId}/operations`}>Ver operación en vivo</Link>{isFinalized && <a className="rounded-lg border border-border bg-input-background px-3 py-2 text-xs font-semibold text-text-primary hover:bg-surface-hover" href={`/api/events/${eventId}/operational-summary/export`}>Exportar CSV</a>}<Button variant="secondary" size="sm" onClick={() => { loadSummary(); if (activeTab !== 'summary') loadDetail(activeTab, page); }}><RefreshCw size={15} />Actualizar</Button></div>
    </header>
    <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Secciones de analítica operacional">{TABS.map((tab) => <button key={tab.id} type="button" onClick={() => changeTab(tab.id)} className={`shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition-colors ${activeTab === tab.id ? 'border-brand-primary text-brand-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}>{tab.label}</button>)}</nav>
    {error && <PageErrorBanner message={error} onRetry={() => activeTab === 'summary' ? loadSummary() : loadDetail(activeTab, page)} />}
    {isUpcoming ? <EmptyState compact icon={Clock3} title="El evento todavía no comenzó" message={summary.message || 'Las métricas operativas estarán disponibles cuando comience la operación del evento.'} /> : isFinalizationState ? <EmptyState compact icon={finalization.status === 'FINALIZATION_FAILED' ? AlertTriangle : Clock3} title={finalization.status === 'FINALIZATION_FAILED' ? 'No pudimos consolidar el resumen operacional' : finalization.status === 'FINALIZING' ? 'Estamos consolidando las métricas operativas' : 'El resumen está listo para consolidarse'} message={finalization.snapshot?.errorMessage || (finalization.status === 'READY_TO_FINALIZE' ? 'El evento terminó. La consolidación final se ejecuta de forma segura para preservar este resultado.' : 'No se muestran números finales hasta completar la consolidación.')} action={['READY_TO_FINALIZE', 'FINALIZATION_FAILED'].includes(finalization.status) ? <Button size="sm" onClick={async () => { await api.post(`/api/events/${eventId}/operational-summary/finalize`); await loadSummary(); }}>{finalization.status === 'FINALIZATION_FAILED' ? 'Reintentar consolidación' : 'Consolidar resumen'}</Button> : null} /> : activeTab === 'summary' ? <>
      <DataQuality warnings={warnings} />
      <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-surface sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-3 xl:grid-cols-6">
        <Metric icon={Users} label="Disponibilidad staff" value={formatPercent(summary.staff?.availabilityRatio)} context={`${formatDuration(summary.staff?.onlineSeconds)} / ${formatDuration(summary.staff?.expectedSeconds)}`} definition="Proporción del tiempo esperado en que el staff reportó actividad operacional válida." />
        <Metric icon={Zap} label="Disponibilidad GPS" value={formatPercent(summary.gps?.gpsUptimeRatio)} context={`${formatDuration(summary.gps?.gpsAvailableSeconds)} / ${formatDuration(summary.gps?.gpsExpectedSeconds)}`} definition="Proporción del tiempo esperado con señal GPS válida, según el historial canónico." />
        <Metric icon={CheckCircle2} label="Checkpoints" value={formatPercent(summary.checkpoints?.completionRatio)} context={`${formatCount(summary.checkpoints?.requiredReached)} / ${formatCount(summary.checkpoints?.requiredTotal)} alcanzados`} definition="Porcentaje de checkpoints requeridos que fueron alcanzados." />
        <Metric icon={Route} label="Rutas" value={formatPercent(summary.routes?.completionRatio)} context={`${formatCount(summary.routes?.completed)} / ${formatCount(summary.routes?.total)} completas`} definition="Porcentaje de rutas completadas; el progreso ponderado por checkpoints se informa por separado en Rutas." />
        <Metric icon={ShieldAlert} label="Incidentes" value={formatCount(summary.incidents?.total)} context={`${formatCount(summary.incidents?.unresolved)} sin resolver`} definition="Cantidad de incidentes operativos registrados durante la ventana del evento." />
        <Metric icon={Clock3} label="Resolución" value={formatDuration(summary.incidents?.averageResolutionSeconds)} context="Promedio de incidentes resueltos" definition="Tiempo promedio de resolución únicamente para incidentes que tienen una resolución válida." />
      </div>
      <div className="grid gap-4 lg:grid-cols-2"><section className="border-y border-border py-5"><h2 className="text-base font-semibold text-text-primary">Lectura rápida</h2><p className="mt-1 text-sm text-text-secondary">Los valores se calculan en backend sobre la ventana operacional del evento. Los datos en curso pueden cambiar.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-input-background/60 p-4"><p className="text-xs text-text-muted">Staff con actividad</p><p className="mt-1 text-xl font-bold text-text-primary">{formatCount(summary.staff?.staffCountWithActivity)} / {formatCount(summary.staff?.staffCountExpected)}</p></div><div className="rounded-lg bg-input-background/60 p-4"><p className="text-xs text-text-muted">Vehículos disponibles</p><p className="mt-1 text-xl font-bold text-text-primary">{formatCount(summary.vehicles?.expectedCount)}</p></div></div></section><section className="border-y border-border py-5"><h2 className="text-base font-semibold text-text-primary">Cómo leer estos datos</h2><p className="mt-1 text-sm leading-relaxed text-text-secondary">Un valor <strong className="text-text-primary">N/A</strong> significa que la métrica no aplica o todavía no tiene base suficiente. Un cero representa una medición válida igual a cero.</p><p className="mt-3 text-xs text-text-muted">Ventana: {formatDate(summary.window?.start)} — {formatDate(summary.window?.end)}</p></section></div>
    </> : <section className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold text-text-primary">{TABS.find((tab) => tab.id === activeTab)?.label}</h2><p className="mt-1 text-sm text-text-secondary">Detalle acotado del evento, sin datos personales innecesarios.</p></div>{detailLoading && <span className="text-xs text-text-muted">Cargando…</span>}</div><DataQuality warnings={qualityWarnings(currentDetail?.summary)} /><DetailTable tab={activeTab} payload={currentDetail} /><div className="flex justify-end gap-2"><Button variant="secondary" size="sm" disabled={page === 0 || detailLoading} onClick={() => loadDetail(activeTab, Math.max(0, page - 50))}>Anterior</Button><Button variant="secondary" size="sm" disabled={!hasMore || detailLoading} onClick={() => loadDetail(activeTab, page + 50)}>Siguiente</Button></div></section>}
  </section>;
}
