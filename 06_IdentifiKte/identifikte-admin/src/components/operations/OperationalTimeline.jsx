import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, MapPin, RefreshCw, ShieldAlert } from 'lucide-react';
import api from '../../services/api';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';

const CATEGORY_LABELS = { ALL: 'Todo', INCIDENTS: 'Incidentes', GPS: 'GPS', CHECKPOINTS: 'Puntos de control', ALERTS: 'Alertas' };
const CATEGORY_ICONS = { INCIDENTS: AlertTriangle, GPS: ShieldAlert, CHECKPOINTS: CheckCircle2, ALERTS: ShieldAlert, SYSTEM: Activity };
const CATEGORY_VARIANTS = { INCIDENTS: 'warning', GPS: 'error', CHECKPOINTS: 'success', ALERTS: 'warning', SYSTEM: 'default' };
const formatTime = (value) => value ? new Date(value).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '--:--';
const formatAbsolute = (value) => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' }) : 'Sin fecha';
const formatRelative = (value) => { if (!value) return 'Sin fecha'; const minutes = Math.floor(Math.max(0, Date.now() - new Date(value).getTime()) / 60000); if (minutes < 1) return 'Ahora'; if (minutes < 60) return `Hace ${minutes} min`; return `Hace ${Math.floor(minutes / 60)} h`; };
const sortItems = (items) => [...items].sort((a, b) => (new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()) || String(b.id).localeCompare(String(a.id)));

export function OperationalTimeline({ eventId, refreshKey = 0, compact = false, onItemClick }) {
  const [category, setCategory] = useState('ALL');
  const [items, setItems] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async ({ append = false } = {}) => {
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    try {
      const params = { limit: compact ? 8 : 50 };
      if (category !== 'ALL') params.type = category;
      if (append && nextCursor) params.cursor = nextCursor;
      const response = await api.get(`/api/events/${eventId}/operations/timeline`, { params });
      const incoming = response.data.data?.items || [];
      setItems((current) => sortItems(Array.from(new Map((append ? [...current, ...incoming] : incoming).map((item) => [item.id, item])).values())));
      setNextCursor(response.data.data?.nextCursor || null);
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'No pudimos cargar la actividad operacional.');
    } finally { setLoading(false); setLoadingMore(false); }
  }, [category, compact, eventId, nextCursor]);

  useEffect(() => { setItems([]); setNextCursor(null); }, [category, eventId]);
  useEffect(() => { void load(); }, [eventId, category, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibleItems = useMemo(() => compact ? items.slice(0, 8) : items, [compact, items]);

  return <section className="rounded-2xl border border-border bg-surface shadow-sm" aria-label="Timeline operacional">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3">
      <div className="flex items-center gap-2 text-sm font-bold text-text-primary"><Activity size={17} className="text-brand-primary" />Actividad operacional</div>
      <div className="flex flex-wrap items-center gap-2"><div className="flex rounded-lg border border-border-subtle bg-background p-0.5" role="tablist" aria-label="Filtrar actividad">{Object.entries(CATEGORY_LABELS).map(([value, label]) => <button type="button" role="tab" aria-selected={category === value} key={value} onClick={() => setCategory(value)} className={`rounded-md px-2 py-1 text-[11px] font-medium ${category === value ? 'bg-brand-primary/10 text-brand-primary' : 'text-text-muted hover:text-text-primary'}`}>{label}</button>)}</div><Button variant="ghost" size="compact" onClick={() => load()} disabled={loading}><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /></Button></div>
    </div>
    <div className="p-4">{loading && !items.length ? <div className="space-y-3" aria-label="Cargando actividad"><div className="h-12 animate-pulse rounded-xl bg-background" /><div className="h-12 animate-pulse rounded-xl bg-background" /><div className="h-12 animate-pulse rounded-xl bg-background" /></div> : error && !items.length ? <div className="rounded-xl border border-semantic-error/30 bg-semantic-error/5 p-4"><p className="text-sm text-text-secondary">{error}</p><Button className="mt-3" variant="secondary" size="compact" onClick={() => load()}>Reintentar</Button></div> : !visibleItems.length ? <EmptyState icon={Activity} title="Sin actividad todavía" message="Los hechos operativos persistidos aparecerán aquí." compact /> : <><div className="space-y-1">{visibleItems.map((item) => { const Icon = CATEGORY_ICONS[item.category] || Activity; const iconClass = item.category === 'INCIDENTS' ? 'text-warning' : item.category === 'GPS' ? 'text-danger' : item.category === 'CHECKPOINTS' ? 'text-success' : 'text-brand-primary'; const clickable = Boolean(onItemClick && (item.subject || item.mapTarget)); return <button type="button" key={item.id} disabled={!clickable} onClick={() => clickable && onItemClick(item)} className={`group flex w-full gap-3 rounded-xl p-2 text-left ${clickable ? 'cursor-pointer hover:bg-background' : 'cursor-default'}`}><div className="flex w-14 shrink-0 flex-col items-center gap-1 pt-0.5"><span className="text-xs font-semibold text-text-primary">{formatTime(item.occurredAt)}</span><span className="text-[10px] text-text-muted" title={formatAbsolute(item.occurredAt)}>{formatRelative(item.occurredAt)}</span></div><div className="relative flex min-w-0 flex-1 gap-3 border-l border-border-subtle pl-4"><span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-background ${iconClass}`}><Icon size={14} aria-hidden="true" /></span><span className="min-w-0"><span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-text-primary"><span>{item.title}</span>{item.severity && <Badge variant={item.severity === 'CRITICAL' ? 'error' : item.severity === 'HIGH' ? 'warning' : 'default'}>{item.severity}</Badge>}</span>{item.message && <span className="mt-0.5 block truncate text-xs text-text-secondary">{item.message}</span>}{item.mapTarget && <span className="mt-1 block text-[11px] text-text-muted"><MapPin size={12} className="mr-1 inline" />Ver ubicación asociada</span>}</span></div></button>; })}</div>{!compact && nextCursor && <div className="mt-4 flex justify-center"><Button variant="secondary" size="compact" onClick={() => load({ append: true })} disabled={loadingMore}>{loadingMore ? 'Cargando...' : 'Cargar más'}</Button></div>}</>}</div>
  </section>;
}
