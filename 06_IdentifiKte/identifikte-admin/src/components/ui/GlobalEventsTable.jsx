import { useMemo, useState } from 'react';
import { ArrowUpDown, BarChart3, CalendarDays, CheckSquare, ExternalLink, Search, Square } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from './EmptyState';
import { formatFinanceAmount } from '../../utils/financeMoney';

const numberFormatter = new Intl.NumberFormat('es-AR');
const formatCount = (value) => numberFormatter.format(Number(value || 0));
const formatDate = (value) => value ? new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value)).replace('.', '') : 'Sin fecha';
const isActive = (status) => ['published', 'active'].includes(status);
const STATUS_LABELS = { draft: 'Borrador', active: 'Activo', published: 'Activo', finished: 'Finalizado', completed: 'Finalizado', cancelled: 'Cancelado', archived: 'Archivado' };
const statusLabel = (event) => {
  const key = String(event?.eventStatus || '').toLowerCase();
  if (STATUS_LABELS[key]) return STATUS_LABELS[key];
  const time = event?.eventDate ? new Date(event.eventDate).getTime() : NaN;
  if (!Number.isNaN(time) && time < Date.now()) return 'Finalizado';
  return 'Próximo';
};

export function GlobalEventsTable({ events = [], currency, onCompare }) {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState('income');
  const [sortDirection, setSortDirection] = useState('desc');
  const [selectedIds, setSelectedIds] = useState([]);

  const handleSort = (field) => {
    if (sortField === field) setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDirection('desc'); }
  };
  const filteredEvents = useMemo(() => events
    .filter((event) => !searchTerm || event.eventName?.toLowerCase().includes(searchTerm.toLowerCase()))
    .filter((event) => statusFilter === 'all' || (statusFilter === 'active' ? isActive(event.eventStatus) : !isActive(event.eventStatus)))
    .slice()
    .sort((a, b) => {
      const aValue = a[sortField] ?? 0; const bValue = b[sortField] ?? 0;
      if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    }), [events, searchTerm, sortField, sortDirection, statusFilter]);
  const toggleSelection = (eventId) => setSelectedIds((ids) => ids.includes(eventId) ? ids.filter((id) => id !== eventId) : ids.length < 2 ? [...ids, eventId] : [ids[1], eventId]);
  const selectedCount = selectedIds.length;

  if (!events.length) return <section className="overflow-hidden rounded-xl border border-border bg-surface"><div className="border-b border-border-subtle p-5"><h2 className="text-xl font-semibold text-text-primary">Rendimiento por evento</h2><p className="mt-1 text-sm text-text-secondary">Compará resultados y abrí el detalle de cada evento.</p></div><EmptyState icon={CalendarDays} title="Todavía no hay eventos para analizar" message="Creá tu primer evento para comenzar a ver métricas globales." compact /></section>;

  return <section className="overflow-hidden rounded-xl border border-border bg-surface">
    <div className="flex flex-col gap-4 border-b border-border-subtle p-5 lg:flex-row lg:items-end lg:justify-between">
      <div><h2 className="text-xl font-semibold text-text-primary">Rendimiento por evento</h2><p className="mt-1 text-sm text-text-secondary">Compará resultados y abrí el detalle de cada evento.</p></div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative block"><Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" aria-hidden="true" /><span className="sr-only">Buscar eventos</span><input type="search" placeholder="Buscar eventos..." value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} className="min-h-11 w-full rounded-lg border border-border bg-background py-2 pl-10 pr-3 text-sm text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-brand-primary sm:w-64" /></label>
        <button type="button" disabled={selectedCount !== 2} onClick={() => onCompare?.(selectedIds)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-45"><BarChart3 size={17} aria-hidden="true" />Comparar</button>
        <label className="relative"><span className="sr-only">Filtrar por estado</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="min-h-11 appearance-none rounded-lg border border-border bg-background py-2 pl-3 pr-8 text-sm font-medium text-text-primary outline-none focus:border-brand-primary"><option value="all">Todos los estados</option><option value="active">Activos</option><option value="other">Próximos o finalizados</option></select></label>
      </div>
    </div>
    <div className="overflow-x-auto custom-scrollbar"><table className="w-full min-w-[820px] text-left text-sm"><thead className="border-b border-border bg-background text-xs font-semibold text-text-secondary"><tr><th className="w-12 px-5 py-4"><span className="sr-only">Seleccionar para comparar</span></th><SortHeader label="Evento" field="eventName" current={sortField} onSort={handleSort} /><SortHeader label="Fecha" field="eventDate" current={sortField} onSort={handleSort} /><SortHeader label="Recaudación" field="income" current={sortField} onSort={handleSort} align="right" /><SortHeader label="Cobranza" field="ticketsPaid" current={sortField} onSort={handleSort} align="right" /><th className="px-5 py-4 text-right">Estado</th><th className="px-5 py-4 text-right">Acción</th></tr></thead><tbody className="divide-y divide-border-subtle">
      {filteredEvents.map((event) => {
        const paid = Number(event.ticketsPaid || event.ticketsSold || 0);
        const denominator = paid + Number(event.ticketsPending || 0) + Number(event.ticketsRefunded || 0);
        const collectionRate = denominator ? Math.round((paid / denominator) * 1000) / 10 : 0;
        const selected = selectedIds.includes(event.eventId); const active = isActive(event.eventStatus);
        return <tr key={event.eventId} className="transition-colors hover:bg-surface-hover"><td className="px-5 py-4"><button type="button" onClick={() => toggleSelection(event.eventId)} aria-label={selected ? `Quitar ${event.eventName} de la comparación` : `Seleccionar ${event.eventName} para comparar`} aria-pressed={selected} className="grid h-9 w-9 place-items-center rounded-md text-text-secondary hover:bg-background hover:text-brand-primary">{selected ? <CheckSquare size={19} className="text-brand-primary" aria-hidden="true" /> : <Square size={19} aria-hidden="true" />}</button></td><td className="px-5 py-4 font-semibold text-text-primary">{event.eventName}</td><td className="px-5 py-4 text-text-secondary">{formatDate(event.eventDate)}</td><td className="px-5 py-4 text-right font-semibold text-text-primary">{formatFinanceAmount(event.income, event.currency || currency)}</td><td className="px-5 py-4 text-right font-semibold text-text-primary">{collectionRate.toLocaleString('es-AR')}%</td><td className="px-5 py-4 text-right"><span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${active ? 'bg-brand-primary/10 text-brand-primary' : 'bg-surface-elevated text-text-secondary'}`}><span className={`h-2 w-2 rounded-full ${active ? 'bg-brand-primary' : 'bg-text-muted'}`} />{statusLabel(event)}</span></td><td className="px-5 py-4 text-right"><button type="button" onClick={() => navigate(`/event/${event.eventId}/reports`)} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-colors ${active ? 'border-brand-primary bg-brand-primary text-background hover:brightness-110' : 'border-border text-text-primary hover:bg-surface-elevated'}`}><ExternalLink size={15} aria-hidden="true" />{active ? 'Gestionar' : 'Ver evento'}</button></td></tr>;
      })}
      {!filteredEvents.length && <tr><td colSpan={7} className="px-5 py-10 text-center text-text-secondary">No se encontraron eventos con esos filtros.</td></tr>}
    </tbody></table></div>
    <footer className="flex flex-col gap-2 border-t border-border-subtle px-5 py-3 text-sm text-text-secondary sm:flex-row sm:items-center sm:justify-between"><span>{selectedCount === 2 ? 'Listo para comparar los 2 eventos seleccionados.' : 'Seleccioná dos eventos para compararlos.'}</span><span>Mostrando {formatCount(filteredEvents.length)} {filteredEvents.length === 1 ? 'evento' : 'eventos'}</span></footer>
  </section>;
}

function SortHeader({ label, field, current, onSort, align = 'left' }) {
  return <th className={`px-5 py-4 ${align === 'right' ? 'text-right' : ''}`}><button type="button" onClick={() => onSort(field)} className={`inline-flex items-center gap-1.5 transition-colors hover:text-text-primary ${align === 'right' ? 'justify-end' : ''}`}>{label}<ArrowUpDown size={13} aria-hidden="true" /></button></th>;
}
