import { useState, useMemo } from 'react';
import { CalendarDays, ArrowUpDown, ExternalLink, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from './EmptyState';

const numberFormatter = new Intl.NumberFormat('es-AR');

const formatMoney = (value, currency = 'ARS', fractionDigits = 0) => {
  const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
  return new Intl.NumberFormat(locales[currency] || 'es-AR', {
    style: 'currency',
    currency: currency || 'ARS',
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  }).format(Number(value || 0));
};

const formatCount = (value) => numberFormatter.format(Number(value || 0));

export function GlobalEventsTable({ events = [], currency = 'ARS' }) {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [sortField, setSortField] = useState('income');
  const [sortDirection, setSortDirection] = useState('desc'); // 'asc' or 'desc'

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const filteredAndSortedEvents = useMemo(() => {
    let filtered = events;
    
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(e => e.eventName?.toLowerCase().includes(term));
    }

    return filtered.sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      // Handle missing values
      if (aVal === undefined) aVal = 0;
      if (bVal === undefined) bVal = 0;

      if (typeof aVal === 'string') aVal = aVal.toLowerCase();
      if (typeof bVal === 'string') bVal = bVal.toLowerCase();

      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [events, searchTerm, sortField, sortDirection]);

  if (events.length === 0) {
    return (
      <div className="bg-surface-overlay border border-border-default rounded-xl overflow-hidden flex flex-col mb-8">
        <div className="p-5 border-b border-border-subtle bg-surface-elevated">
          <h2 className="text-base font-semibold text-text-primary">Rendimiento por evento</h2>
          <p className="text-xs text-text-secondary mt-1">Compará ingresos, inscripciones y cobranzas de todos tus eventos.</p>
        </div>
        <EmptyState icon={CalendarDays} title="Todavía no hay eventos para analizar" message="Crea tu primer evento para comenzar a ver métricas globales." compact />
      </div>
    );
  }

  return (
    <div className="bg-surface-overlay border border-border-default rounded-xl overflow-hidden flex flex-col mb-8 shadow-sm">
      <div className="p-5 border-b border-border-subtle bg-surface-elevated flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-text-primary">Rendimiento por evento</h2>
          <p className="text-xs text-text-secondary mt-1">Compará ingresos, inscripciones y cobranzas de todos tus eventos.</p>
        </div>
        
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
          <input 
            type="text" 
            placeholder="Buscar evento..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full sm:w-64 pl-9 pr-4 py-2 bg-surface-base border border-border-default rounded-lg text-sm text-text-primary focus:outline-none focus:border-brand-primary transition-colors"
          />
        </div>
      </div>

      {events.length === 1 && (
        <div className="px-5 py-3 bg-brand-primary/10 border-b border-brand-primary/20 text-brand-primary text-sm font-medium flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-brand-primary"></div>
          Actualmente estás viendo datos de 1 único evento en la organización.
        </div>
      )}

      <div className="overflow-x-auto custom-scrollbar" style={{ maxHeight: '500px' }}>
        <table className="w-full text-sm text-left">
          <thead className="bg-surface-base border-b border-border-default sticky top-0 z-10 shadow-sm">
            <tr>
              <th 
                className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider cursor-pointer hover:bg-surface-hover transition-colors"
                onClick={() => handleSort('eventName')}
              >
                <div className="flex items-center gap-1">Evento <ArrowUpDown size={12} /></div>
              </th>
              <th 
                className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider text-right cursor-pointer hover:bg-surface-hover transition-colors"
                onClick={() => handleSort('ticketsSold')}
              >
                <div className="flex items-center justify-end gap-1">Inscripciones <ArrowUpDown size={12} /></div>
              </th>
              <th 
                className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider text-right cursor-pointer hover:bg-surface-hover transition-colors"
                onClick={() => handleSort('ticketsPending')}
              >
                <div className="flex items-center justify-end gap-1">Pendientes <ArrowUpDown size={12} /></div>
              </th>
              <th 
                className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider text-right cursor-pointer hover:bg-surface-hover transition-colors"
                onClick={() => handleSort('projectedRevenue')}
              >
                <div className="flex items-center justify-end gap-1">Proyección <ArrowUpDown size={12} /></div>
              </th>
              <th 
                className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider text-right cursor-pointer hover:bg-surface-hover transition-colors"
                onClick={() => handleSort('income')}
              >
                <div className="flex items-center justify-end gap-1">Recaudación <ArrowUpDown size={12} /></div>
              </th>
              <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider text-right">
                Acción
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {filteredAndSortedEvents.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-text-tertiary">
                  No se encontraron eventos con ese nombre.
                </td>
              </tr>
            ) : (
              filteredAndSortedEvents.map((event, index) => {
                const totalTickets = event.ticketsSold + event.ticketsPending;
                const paymentRate = totalTickets > 0 ? Math.round((event.ticketsSold / totalTickets) * 100) : 0;
                
                return (
                  <tr
                    key={event.eventId || index}
                    className="hover:bg-surface-hover transition-colors group"
                  >
                    <td className="px-5 py-4">
                      <div className="font-semibold text-text-primary">{event.eventName}</div>
                      <div className="text-xs text-text-tertiary flex items-center gap-2 mt-0.5">
                        <span className={`inline-block w-2 h-2 rounded-full ${event.eventStatus === 'published' || event.eventStatus === 'active' ? 'bg-semantic-success' : 'bg-text-tertiary'}`}></span>
                        {event.eventStatus === 'published' || event.eventStatus === 'active' ? 'Activo' : 'Borrador / Finalizado'}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="font-medium text-text-primary">{formatCount(event.ticketsSold)}</div>
                      {totalTickets > 0 && <div className="text-[10px] text-text-tertiary mt-0.5">{paymentRate}% tasa de pago</div>}
                    </td>
                    <td className="px-5 py-4 text-right text-text-secondary">
                      {formatCount(event.ticketsPending)}
                    </td>
                    <td className="px-5 py-4 text-right font-medium text-text-secondary">
                      {formatMoney(event.projectedRevenue || 0, currency)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="font-bold text-semantic-success text-[15px]">
                        {formatMoney(event.income, currency)}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        onClick={() => navigate(`/event/${event.eventId}/reports`)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-base border border-border-default text-text-secondary text-xs font-medium hover:text-white hover:bg-surface-elevated hover:border-border-strong transition-all opacity-0 group-hover:opacity-100 focus:opacity-100"
                        title="Ir al reporte detallado del evento"
                      >
                        <ExternalLink size={14} />
                        Detalle
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
