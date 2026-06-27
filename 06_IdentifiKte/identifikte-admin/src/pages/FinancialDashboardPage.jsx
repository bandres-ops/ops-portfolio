import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Loader } from '../components/ui/Loader';
import {
  ArrowUpRight,
  CalendarDays,
  DollarSign,
  Download,
  ReceiptText,
  Ticket,
  TrendingUp,
  Wallet,
} from 'lucide-react';

const numberFormatter = new Intl.NumberFormat('es-AR');

const formatMoney = (value, maximumFractionDigits = 0) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits,
  }).format(Number(value || 0));

const formatCount = (value) => numberFormatter.format(Number(value || 0));

const StatCard = ({ icon: Icon, label, value, note, colorClass, bgClass }) => (
  <Card className="flex flex-col sm:flex-row items-start sm:items-center gap-4 hover:-translate-y-0.5 transition-transform duration-normal shadow-sm">
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${bgClass} ${colorClass}`}>
      <Icon size={24} />
    </div>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-semibold text-text-secondary mb-1">{label}</div>
      <div className="text-2xl font-black text-text-primary tracking-tight truncate" title={value}>{value}</div>
      {note && <div className="text-xs text-text-tertiary mt-1 truncate" title={note}>{note}</div>}
    </div>
  </Card>
);

const SectionCard = ({ title, subtitle, children, className = '' }) => (
  <Card className={`flex flex-col ${className}`}>
    <div className="mb-6">
      <h2 className="text-lg font-bold text-text-primary">{title}</h2>
      {subtitle && <p className="text-sm text-text-secondary mt-1">{subtitle}</p>}
    </div>
    <div className="flex-1">
      {children}
    </div>
  </Card>
);

const formatMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return new Intl.DateTimeFormat('es-AR', {
    month: 'short',
    year: 'numeric',
  }).format(date).replace('.', '');
};

function MetricBars({ items, labelKey, valueKey, noteKey, noteFormatter, colorClass = 'bg-brand-primary', emptyLabel = 'Sin datos' }) {
  const maxValue = Math.max(...items.map((item) => Number(item[valueKey] || 0)), 1);

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-border-default rounded-xl bg-surface-base text-text-secondary text-sm">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {items.map((item) => {
        const value = Number(item[valueKey] || 0);
        const width = Math.max((value / maxValue) * 100, value > 0 ? 4 : 0);

        return (
          <div key={String(item[labelKey])} className="grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-2 md:gap-4 items-center">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-sm font-bold text-text-primary truncate" title={item[labelKey]}>{item[labelKey]}</span>
              {noteKey && (
                <span className="text-xs text-text-secondary truncate">
                  {noteFormatter ? noteFormatter(item[noteKey], item) : item[noteKey]}
                </span>
              )}
            </div>
            <div className="h-3 bg-surface-overlay rounded-full overflow-hidden w-full hidden md:block">
              <div className={`h-full rounded-full shadow-sm ${colorClass}`} style={{ width: `${width}%` }} />
            </div>
            <div className="text-sm font-bold text-text-primary whitespace-nowrap">
              {formatMoney(value)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MonthlyBars({ items }) {
  const maxValue = Math.max(
    ...items.flatMap((item) => [Number(item.income || 0), Number(item.pendingCollection || 0)]),
    1
  );

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-border-default rounded-xl bg-surface-base text-text-secondary text-sm">
        Sin datos mensuales
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-4 text-xs font-medium text-text-secondary mb-2">
        <span className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-brand-primary to-blue-400" />
          Ingresos cobrados
        </span>
        <span className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-semantic-warning to-yellow-400" />
          Pendientes
        </span>
      </div>
      
      <div className="flex flex-col gap-3">
        {items.map((item) => {
          const incomeWidth = Math.max((Number(item.income || 0) / maxValue) * 100, item.income > 0 ? 4 : 0);
          const pendingWidth = Math.max((Number(item.pendingCollection || 0) / maxValue) * 100, item.pendingCollection > 0 ? 4 : 0);

          return (
            <div key={item.month} className="grid grid-cols-1 md:grid-cols-[120px_1fr] gap-2 md:gap-4 items-start">
              <div className="text-sm font-bold text-text-primary capitalize pt-1">
                {item.label || formatMonthLabel(item.month)}
              </div>
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-[1fr_auto] gap-3 items-center">
                  <div className="h-2.5 bg-surface-overlay rounded-full overflow-hidden w-full">
                    <div className="h-full rounded-full bg-gradient-to-r from-brand-primary to-blue-400" style={{ width: `${incomeWidth}%` }} />
                  </div>
                  <span className="text-xs font-bold text-text-secondary whitespace-nowrap min-w-[80px] text-right">
                    {formatMoney(item.income)}
                  </span>
                </div>
                <div className="grid grid-cols-[1fr_auto] gap-3 items-center">
                  <div className="h-2.5 bg-surface-overlay rounded-full overflow-hidden w-full">
                    <div className="h-full rounded-full bg-gradient-to-r from-semantic-warning to-yellow-400" style={{ width: `${pendingWidth}%` }} />
                  </div>
                  <span className="text-xs font-bold text-text-secondary whitespace-nowrap min-w-[80px] text-right">
                    {formatMoney(item.pendingCollection)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function FinancialDashboardPage() {
  const { eventId } = useParams();
  const isEventView = Boolean(eventId);
  const toast = useToast();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const fetchReport = async () => {
      setLoading(true);
      setError('');

      try {
        const url = isEventView
          ? `/api/events/${eventId}/finance-dashboard`
          : '/api/superadmin/finance-dashboard';
        const response = await api.get(url);

        if (cancelled) return;
        setReport(response.data.data);
      } catch (err) {
        if (cancelled) return;
        const message = err.response?.data?.error?.message || 'No se pudo cargar el dashboard financiero.';
        setError(message);
        toast.error(message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchReport();

    return () => {
      cancelled = true;
    };
  }, [eventId, isEventView, refreshKey, toast]);

  const scopeTitle = isEventView ? 'Finanzas del evento' : 'Dashboard financiero';
  const scopeSubtitle = isEventView
    ? 'Resumen operativo y financiero del evento seleccionado.'
    : 'Lectura consolidada de ingresos, cobranzas y tickets de todos los eventos.';

  const topEvent = report?.topEvent || null;
  const eventCards = useMemo(() => (report?.events || []).slice(0, 8), [report]);
  const categoryCards = useMemo(() => (report?.ticketCategories || []).slice(0, 8), [report]);
  const monthlyCards = report?.monthly || [];

  const displayEventIncome = isEventView
    ? formatMoney(report?.summary?.totalIncome)
    : formatMoney(topEvent?.income);

  const displayEventLabel = isEventView
    ? 'Ingresos del evento'
    : 'Ingresos por evento';

  const displayEventNote = isEventView
    ? 'Total cobrado'
    : (topEvent?.eventName || 'Sin eventos');

  const handleExport = async (format) => {
    if (isEventView) return;

    setExporting(format);
    try {
      const response = await api.get('/api/superadmin/finance-dashboard/export', {
        params: {
          page: 1,
          limit: 100,
          format,
        },
        responseType: 'blob',
      });
      downloadResponseFile(response, `reporte-financiero.${format}`);
    } catch (err) {
      console.error(err);
      const message = err.response?.data?.error?.message || 'No se pudo exportar el reporte financiero.';
      setError(message);
      toast.error(message);
    } finally {
      setExporting('');
    }
  };

  return (
    <div className="flex min-h-screen bg-surface-overlay page-transition-enter relative overflow-hidden">
      {/* Decorative Background */}
      <div className="absolute inset-0 h-[280px] bg-gradient-to-br from-brand-primary/5 to-semantic-success/5 pointer-events-none z-0" />
      
      <Sidebar eventId={eventId} className="z-10 relative" />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto relative z-10">
        
        {/* Hero Section */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-8 p-6 lg:p-8 rounded-3xl bg-surface-inverse text-text-inverse shadow-xl overflow-hidden relative">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-brand-primary/20 to-purple-500/20 blur-3xl rounded-full translate-x-1/3 -translate-y-1/3 pointer-events-none" />
          
          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 mb-3 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-brand-primary bg-brand-primary/10 border border-brand-primary/20 rounded-full">
              {isEventView ? 'Reporte del evento' : 'Reporte global'}
            </span>
            <h1 className="text-3xl lg:text-4xl font-black tracking-tight mb-2">{scopeTitle}</h1>
            <p className="text-text-tertiary max-w-xl">{scopeSubtitle}</p>
          </div>
          
          <div className="flex flex-col items-start lg:items-end gap-3 relative z-10">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-border-default/20 bg-surface-white/10 backdrop-blur-md text-sm font-bold shadow-sm">
              <ArrowUpRight size={18} className="text-brand-primary" />
              <span>{isEventView ? 'Acceso por evento' : 'Vista consolidada'}</span>
            </div>
            
            {!isEventView && (
              <div className="flex flex-wrap gap-2">
                <Button 
                  variant="secondary" 
                  size="compact" 
                  onClick={() => handleExport('csv')} 
                  disabled={Boolean(exporting)}
                  className="bg-surface-white/10 border-border-default/20 hover:bg-surface-white/20 text-text-inverse"
                >
                  <Download size={14} />
                  CSV
                </Button>
                <Button 
                  variant="secondary" 
                  size="compact" 
                  onClick={() => handleExport('xlsx')} 
                  disabled={Boolean(exporting)}
                  className="bg-surface-white/10 border-border-default/20 hover:bg-surface-white/20 text-text-inverse"
                >
                  <Download size={14} />
                  XLSX
                </Button>
              </div>
            )}
          </div>
        </div>

        <PageErrorBanner message={error} onRetry={() => setRefreshKey((value) => value + 1)} />

        {loading ? (
          <div className="flex flex-col items-center justify-center h-64 text-text-tertiary">
            <Loader className="w-8 h-8 mb-4" />
            <p>Cargando dashboard financiero...</p>
          </div>
        ) : report ? (
          <>
            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
              <StatCard
                icon={DollarSign}
                label="Ingresos totales"
                value={formatMoney(report.summary.totalIncome)}
                note="Cobrado en el rango disponible"
                colorClass="text-blue-500"
                bgClass="bg-blue-500/10"
              />
              <StatCard
                icon={CalendarDays}
                label={displayEventLabel}
                value={displayEventIncome}
                note={displayEventNote}
                colorClass="text-brand-primary"
                bgClass="bg-brand-primary/10"
              />
              <StatCard
                icon={Wallet}
                label="Pendientes de cobro"
                value={formatMoney(report.summary.pendingCollection)}
                note="Saldo esperado"
                colorClass="text-semantic-warning"
                bgClass="bg-semantic-warning/10"
              />
              <StatCard
                icon={Ticket}
                label="Tickets vendidos"
                value={formatCount(report.summary.ticketsSold)}
                note="Pagados"
                colorClass="text-semantic-success"
                bgClass="bg-semantic-success/10"
              />
              <StatCard
                icon={ReceiptText}
                label="Tickets pendientes"
                value={formatCount(report.summary.ticketsPending)}
                note="En espera de cobro"
                colorClass="text-semantic-error"
                bgClass="bg-semantic-error/10"
              />
              <StatCard
                icon={TrendingUp}
                label="Promedio por inscripción"
                value={formatMoney(report.summary.averagePerRegistration, 2)}
                note="Promedio de inscripciones pagas"
                colorClass="text-purple-500"
                bgClass="bg-purple-500/10"
              />
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
              <SectionCard
                title="Ingresos mensuales"
                subtitle="Evolución de cobros y pendientes en los últimos 12 meses."
                className="lg:col-span-2"
              >
                <MonthlyBars items={monthlyCards} />
              </SectionCard>

              <SectionCard
                title="Ingresos por evento"
                subtitle={isEventView ? 'Desglose del evento actual.' : 'Ranking de eventos con mayor facturación.'}
              >
                <MetricBars
                  items={eventCards}
                  labelKey="eventName"
                  valueKey="income"
                  noteKey="eventStatus"
                  colorClass="bg-brand-primary"
                  emptyLabel="No hay eventos para mostrar"
                />
              </SectionCard>

              <SectionCard
                title="Ingresos por categoría de ticket"
                subtitle="Comparativa de facturación por tipo de entrada."
              >
                <MetricBars
                  items={categoryCards}
                  labelKey="ticketCategory"
                  valueKey="income"
                  noteKey="averagePrice"
                  noteFormatter={(value) => `Promedio ${formatMoney(value, 2)}`}
                  colorClass="bg-semantic-success"
                  emptyLabel="No hay categorías para mostrar"
                />
              </SectionCard>
            </div>

            <Card className="flex flex-col overflow-hidden bg-surface-elevated">
              <div className="p-6 border-b border-border-default">
                <h2 className="text-lg font-bold text-text-primary">Detalle por evento</h2>
                <p className="text-sm text-text-secondary mt-1">Ingresos, tickets vendidos y pendientes de los eventos incluidos.</p>
              </div>

              {report.events.length === 0 ? (
                <div className="flex items-center justify-center h-32 text-text-secondary text-sm">
                  Sin datos disponibles
                </div>
              ) : (
                <div className="p-0 overflow-x-auto">
                  <table className="w-full text-sm text-left text-text-secondary min-w-[800px]">
                    <thead className="text-xs text-text-tertiary uppercase bg-surface-base border-b border-border-default">
                      <tr>
                        <th className="px-6 py-4 font-bold">Evento</th>
                        <th className="px-6 py-4 font-bold">Estado</th>
                        <th className="px-6 py-4 font-bold">Ingresos</th>
                        <th className="px-6 py-4 font-bold">Pendientes</th>
                        <th className="px-6 py-4 font-bold">Vendidos</th>
                        <th className="px-6 py-4 font-bold">Promedio</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle bg-surface-white">
                      {report.events.map((row) => (
                        <tr key={row.eventId} className="hover:bg-surface-overlay transition-colors">
                          <td className="px-6 py-4 font-bold text-text-primary">{row.eventName}</td>
                          <td className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-text-tertiary">{row.eventStatus}</td>
                          <td className="px-6 py-4 font-bold text-brand-primary">{formatMoney(row.income)}</td>
                          <td className="px-6 py-4 font-semibold">{formatMoney(row.pendingCollection)}</td>
                          <td className="px-6 py-4 font-bold">{formatCount(row.ticketsSold)}</td>
                          <td className="px-6 py-4 text-text-tertiary">{formatMoney(row.averagePerRegistration, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        ) : null}
      </main>
    </div>
  );
}
