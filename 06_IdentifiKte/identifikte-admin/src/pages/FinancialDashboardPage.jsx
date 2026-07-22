import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Card, CardContent } from '../components/ui/Card';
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
  PlusCircle,
} from 'lucide-react';

const numberFormatter = new Intl.NumberFormat('es-AR');

const formatMoney = (value, currency = 'ARS', fractionDigits = 0) => {
  const locales = {
    ARS: 'es-AR',
    MXN: 'es-MX',
    COP: 'es-CO',
    CLP: 'es-CL',
    USD: 'en-US',
    EUR: 'es-ES'
  };
  return new Intl.NumberFormat(locales[currency] || 'es-AR', {
    style: 'currency',
    currency: currency || 'ARS',
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  }).format(Number(value || 0));
};

const formatCount = (value) => numberFormatter.format(Number(value || 0));

const StatCard = ({ icon: Icon, label, value, note, colorClass, bgClass, breakdown }) => (
  <Card elevated hover className={`group border border-border-subtle hover:border-[${colorClass.replace('text-', '')}]/30 hover:shadow-md transition-all duration-300 bg-surface-base`}>
    <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between mb-2">
        <div className="text-sm font-medium text-text-secondary tracking-wide uppercase pr-2">{label}</div>
        <div className={`p-2 rounded-lg flex items-center justify-center ${bgClass} ${colorClass}`}>
          <Icon size={20} strokeWidth={2} />
        </div>
      </div>
      <div>
        <div className="text-4xl font-bold text-text-primary tracking-tight mb-1">{value}</div>
        {note && <div className="text-xs font-semibold text-text-tertiary mt-1">{note}</div>}
        {breakdown && (
          <div className="mt-3 pt-3 border-t border-border-subtle text-xs space-y-1">
            <div className="flex justify-between text-text-secondary">
              <span>Bruto:</span>
              <span>{breakdown.gross}</span>
            </div>
            <div className="flex justify-between text-semantic-danger font-medium">
              <span>Comisión IdentifiKte ({breakdown.feePercent}%):</span>
              <span>- {breakdown.commission}</span>
            </div>
            <div className="flex justify-between text-text-primary font-bold pt-1 mt-1 border-t border-border-subtle/50">
              <span>Neto a cobrar:</span>
              <span>{breakdown.net}</span>
            </div>
          </div>
        )}
      </div>
    </CardContent>
  </Card>
);

const SectionCard = ({ title, subtitle, children, className = '' }) => (
  <Card className={`flex flex-col p-6 lg:p-8 ${className}`}>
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

function MetricBars({ items, labelKey, valueKey, noteKey, noteFormatter, colorClass = 'bg-brand-primary', emptyLabel = 'Sin datos', currency = 'ARS' }) {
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
              {formatMoney(value, currency)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';

function MonthlyBars({ items, currency = 'ARS' }) {
  if (!items || items.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-border-default rounded-[20px] bg-surface-base text-text-secondary text-sm">
        Sin datos mensuales
      </div>
    );
  }

  // Format data for recharts
  const data = items.map(item => ({
    name: item.label || formatMonthLabel(item.month),
    'Cobrado': Number(item.income || 0),
    'Pendiente': Number(item.pendingCollection || 0),
  }));

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-surface-base p-4 border border-border-default rounded-xl shadow-premium">
          <p className="font-bold text-text-primary mb-2 capitalize">{label}</p>
          {payload.map((entry, index) => (
            <div key={index} className="flex items-center gap-2 mb-1">
              <div className="w-3 h-3 rounded-full shadow-sm" style={{ backgroundColor: entry.color }} />
              <span className="text-sm text-text-secondary">{entry.name}:</span>
              <span className="text-sm font-bold text-text-primary">{formatMoney(entry.value, currency)}</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="h-[350px] w-full mt-4">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 10, right: 30, left: 10, bottom: 0 }}
        >
          <defs>
            <linearGradient id="colorCobrado" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#000000" stopOpacity={0.3}/>
              <stop offset="95%" stopColor="#000000" stopOpacity={0}/>
            </linearGradient>
            <linearGradient id="colorPendiente" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3}/>
              <stop offset="95%" stopColor="#F59E0B" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
          <XAxis 
            dataKey="name" 
            axisLine={false} 
            tickLine={false} 
            tick={{ fill: '#6B7280', fontSize: 12, fontWeight: 500 }} 
            dy={10}
            className="capitalize"
          />
          <YAxis 
            axisLine={false} 
            tickLine={false} 
            tick={{ fill: '#6B7280', fontSize: 12 }}
            tickFormatter={(value) => `$${value > 1000 ? (value/1000).toFixed(0) + 'k' : value}`}
            dx={-10}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ paddingTop: '20px' }} iconType="circle" />
          <Area 
            type="monotone" 
            dataKey="Cobrado" 
            stroke="#000000" 
            strokeWidth={3}
            fillOpacity={1} 
            fill="url(#colorCobrado)" 
            activeDot={{ r: 6, strokeWidth: 0, fill: '#000000' }}
          />
          <Area 
            type="monotone" 
            dataKey="Pendiente" 
            stroke="#F59E0B" 
            strokeWidth={3}
            fillOpacity={1} 
            fill="url(#colorPendiente)" 
            activeDot={{ r: 6, strokeWidth: 0, fill: '#F59E0B' }}
          />
        </AreaChart>
      </ResponsiveContainer>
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
  const [exporting, setExporting] = useState(false);
  const parentRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count: report?.events?.length || 0,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56, // Approximate row height
    overscan: 5,
  });

  const loadData = async () => {
    setRefreshKey((value) => value + 1);
  };
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const fetchReport = async () => {
      setLoading(true);
      setError('');

      try {
        let url = '';
        if (isEventView) {
          url = `/api/events/${eventId}/finance-dashboard`;
        } else {
          // If no event view and accessScope is not superadmin (meaning owner), fetch owner dashboard
          url = '/api/superadmin/owner-finance-dashboard';
        }
        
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
    : 'Lectura consolidada de ingresos, cobranzas y entradas de todos los eventos.';

  const topEvent = report?.topEvent || null;
  const eventCards = useMemo(() => (report?.events || []).slice(0, 8), [report]);
  const categoryCards = useMemo(() => (report?.ticketCategories || []).slice(0, 8), [report]);
  const monthlyCards = report?.monthly || [];

  const displayEventIncome = isEventView
    ? formatMoney(report?.summary?.totalIncome, report?.summary?.currency)
    : formatMoney(topEvent?.income, report?.summary?.currency);

  const displayEventLabel = isEventView
    ? (report?.events?.[0]?.eventName || 'Ingresos del evento')
    : 'Ingresos por evento';

  const displayEventNote = isEventView
    ? 'Total cobrado en este evento'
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
    <div className="flex h-screen bg-surface-overlay page-transition-enter relative overflow-hidden">
      {/* Decorative Background */}
      <div className="absolute inset-0 h-[280px] bg-gradient-to-br from-brand-primary/5 to-semantic-success/5 pointer-events-none z-0" />
      
      <Sidebar eventId={eventId} className="z-10 relative" />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto relative z-10">
        
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-10 relative z-10">
          <div>
            <span className="inline-flex items-center gap-2 mb-2 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-brand-primary bg-brand-primary/10 border border-brand-primary/20 rounded-full">
              {isEventView ? 'Reporte del evento' : 'Reporte global'}
            </span>
            <h1 className="text-3xl font-black tracking-tight text-text-primary">{scopeTitle}</h1>
            <p className="text-text-secondary mt-1.5 font-medium">{scopeSubtitle}</p>
          </div>
          
          <div className="flex items-center gap-3">
            {!isEventView && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border-default bg-surface-elevated text-text-primary text-sm font-bold shadow-sm">
                <ArrowUpRight size={18} className="text-brand-primary" />
                <span>Vista consolidada</span>
              </div>
            )}
            
            {!isEventView && (
              <div className="flex items-center gap-2">
                <Button 
                  variant="secondary" 
                  onClick={() => handleExport('csv')} 
                  disabled={Boolean(exporting)}
                >
                  <Download size={16} />
                  CSV
                </Button>
                <Button 
                  variant="secondary" 
                  onClick={() => handleExport('xlsx')} 
                  disabled={Boolean(exporting)}
                >
                  <Download size={16} />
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
            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-10">
              <StatCard
                icon={DollarSign}
                label="Ingresos totales"
                value={formatMoney(report.summary.totalIncome, report.summary.currency)}
                note="Cobrado en el rango disponible"
                colorClass="text-brand-primary"
                bgClass="bg-brand-primary/10"
                breakdown={report.summary.feePercent ? {
                  gross: formatMoney(report.summary.totalIncome, report.summary.currency),
                  feePercent: report.summary.feePercent,
                  commission: formatMoney(report.summary.totalIncome * (report.summary.feePercent / 100), report.summary.currency),
                  net: formatMoney(report.summary.totalIncome * (1 - report.summary.feePercent / 100), report.summary.currency)
                } : null}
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
                icon={TrendingUp}
                label="Ingreso Proyectado"
                value={formatMoney(report.summary.projectedRevenue, report.summary.currency)}
                note={`Vs Real: ${report.summary.revenueVsProjected || 0}%`}
                colorClass="text-purple-600"
                bgClass="bg-purple-600/10"
                breakdown={report.summary.feePercent ? {
                  gross: formatMoney(report.summary.projectedRevenue, report.summary.currency),
                  feePercent: report.summary.feePercent,
                  commission: formatMoney(report.summary.projectedRevenue * (report.summary.feePercent / 100), report.summary.currency),
                  net: formatMoney(report.summary.projectedRevenue * (1 - report.summary.feePercent / 100), report.summary.currency)
                } : null}
              />
              <StatCard
                icon={PlusCircle}
                label="Ingresos por Adicionales"
                value={formatMoney(report.addons?.income || 0, report.summary.currency)}
                note={`Proyectado: ${formatMoney(report.addons?.projected || 0, report.summary.currency)}`}
                colorClass="text-[#10b981]"
                bgClass="bg-[#10b981]/10"
                breakdown={report.summary.feePercent ? {
                  gross: formatMoney(report.addons?.income || 0, report.summary.currency),
                  feePercent: report.summary.feePercent,
                  commission: formatMoney((report.addons?.income || 0) * (report.summary.feePercent / 100), report.summary.currency),
                  net: formatMoney((report.addons?.income || 0) * (1 - report.summary.feePercent / 100), report.summary.currency)
                } : null}
              />
              <StatCard
                icon={Wallet}
                label="Pendientes de cobro"
                value={formatMoney(report.summary.pendingCollection, report.summary.currency)}
                note="Saldo esperado"
                colorClass="text-semantic-warning"
                bgClass="bg-semantic-warning/10"
              />
              <StatCard
                icon={Ticket}
                label="Inscripciones pagadas"
                value={formatCount(report.summary.ticketsSold)}
                note="Con comprobante de pago"
                colorClass="text-semantic-success"
                bgClass="bg-semantic-success/10"
              />
              <StatCard
                icon={ReceiptText}
                label="Inscripciones con deuda"
                value={formatCount(report.summary.ticketsPending)}
                note="En espera de cobro"
                colorClass="text-semantic-error"
                bgClass="bg-semantic-error/10"
              />
              <StatCard
                icon={TrendingUp}
                label="Promedio por inscripción"
                value={formatMoney(report.summary.averagePerRegistration, report.summary.currency, 2)}
                note="Promedio de inscripciones pagas"
                colorClass="text-purple-500"
                bgClass="bg-purple-500/10"
              />
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-10">
              <SectionCard
                title="Ingresos mensuales"
                subtitle="Evolución de cobros y pendientes en los últimos 12 meses."
                className="lg:col-span-2"
              >
                <MonthlyBars items={monthlyCards} currency={report?.summary?.currency} />
              </SectionCard>

              <SectionCard
                title="Ingresos por evento"
                subtitle={isEventView ? 'Desglose del evento actual.' : 'Ranking de eventos con mayor facturación.'}
              >
                <MetricBars
                  currency={report?.summary?.currency}
                  items={eventCards}
                  labelKey="eventName"
                  valueKey="income"
                  noteKey="eventStatus"
                  colorClass="bg-brand-primary"
                  emptyLabel="No hay eventos para mostrar"
                />
              </SectionCard>

              <SectionCard
                title="Ingresos por categoría de entrada"
                subtitle="Comparativa de facturación por tipo de entrada."
              >
                <MetricBars
                  items={categoryCards}
                  labelKey="ticketCategory"
                  valueKey="income"
                  noteKey="averagePrice"
                  noteFormatter={(value) => `Promedio ${formatMoney(value, report?.summary?.currency, 2)}`}
                  colorClass="bg-semantic-success"
                  emptyLabel="No hay categorías para mostrar"
                />
              </SectionCard>
            </div>

            {report.addons?.details?.length > 0 && (
              <Card className="flex flex-col overflow-hidden bg-surface-elevated mb-10 border-brand-primary/20 shadow-sm">
                <div className="p-6 border-b border-border-default bg-brand-primary/5">
                  <h2 className="text-lg font-bold text-text-primary flex items-center gap-2">
                    <PlusCircle size={20} className="text-brand-primary" />
                    Estado de Adicionales (Stock)
                  </h2>
                  <p className="text-sm text-text-secondary mt-1">Ventas, disponibilidad y recaudación de opciones extra del formulario.</p>
                </div>
                <div className="p-0 overflow-x-auto">
                  <table className="w-full text-sm text-left text-text-secondary">
                    <thead className="text-xs text-text-tertiary uppercase bg-surface-base border-b border-border-default">
                      <tr>
                        <th className="px-6 py-4 font-bold whitespace-nowrap">Opción Extra</th>
                        <th className="px-6 py-4 font-bold whitespace-nowrap">Progreso de Cupos</th>
                        <th className="px-6 py-4 font-bold whitespace-nowrap">Recaudado</th>
                        <th className="px-6 py-4 font-bold whitespace-nowrap hidden sm:table-cell">Proyección Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle bg-surface-white">
                      {report.addons.details.map((addon, i) => {
                        const hasLimit = addon.limit != null;
                        const percentage = hasLimit && addon.limit > 0 ? Math.min(100, Math.round((addon.consumed / addon.limit) * 100)) : 0;
                        
                        return (
                          <tr key={i} className="hover:bg-surface-overlay transition-colors">
                            <td className="px-6 py-4">
                              <p className="font-bold text-text-primary mb-1">{addon.name}</p>
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-surface-base text-text-tertiary border border-border-default">
                                {formatMoney(addon.price, report?.summary?.currency)} C/U
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              {hasLimit ? (
                                <div className="w-full max-w-[200px]">
                                  <div className="flex justify-between text-xs mb-1">
                                    <span className="font-bold text-text-primary">{addon.consumed} vendidos</span>
                                    <span className="text-text-tertiary font-medium">de {addon.limit}</span>
                                  </div>
                                  <div className="w-full bg-border-default rounded-full h-2">
                                    <div 
                                      className={`h-2 rounded-full ${percentage >= 100 ? 'bg-semantic-error' : percentage >= 80 ? 'bg-semantic-warning' : 'bg-brand-primary'}`} 
                                      style={{ width: `${percentage}%` }}
                                    ></div>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1 text-sm font-medium">
                                  <span className="text-text-primary font-bold">{addon.consumed}</span>
                                  <span className="text-text-secondary">vendidos (Sin límite)</span>
                                </div>
                              )}
                            </td>
                            <td className="px-6 py-4 font-bold text-[#10b981]">
                              {formatMoney(addon.income, report?.summary?.currency)}
                            </td>
                            <td className="px-6 py-4 font-semibold text-text-secondary hidden sm:table-cell">
                              {hasLimit ? formatMoney(addon.projected, report?.summary?.currency) : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {!isEventView && (
              <Card className="flex flex-col overflow-hidden bg-surface-elevated">
                <div className="p-6 border-b border-border-default">
                  <h2 className="text-lg font-bold text-text-primary">Detalle por evento</h2>
                  <p className="text-sm text-text-secondary mt-1">Ingresos, entradas vendidas y pendientes de los eventos incluidos.</p>
                </div>

                {report.events.length === 0 ? (
                  <div className="flex items-center justify-center h-32 text-text-secondary text-sm">
                    Sin datos disponibles
                  </div>
                ) : (
                  <div 
                    ref={parentRef}
                    className="p-0 overflow-auto max-h-[500px]"
                  >
                    <table className="w-full text-sm text-left text-text-secondary block md:table md:min-w-[800px]">
                      <thead className="hidden md:table-header-group text-xs text-text-tertiary uppercase bg-surface-base border-b border-border-default sticky top-0 z-10">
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
                        {rowVirtualizer.getVirtualItems().length > 0 && (
                          <tr style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }} />
                        )}
                        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                          const row = report.events[virtualRow.index];
                          return (
                            <tr 
                              key={row.eventId} 
                              ref={rowVirtualizer.measureElement}
                              data-index={virtualRow.index}
                              className="hover:bg-surface-overlay transition-colors"
                            >
                              <td className="block md:table-cell px-0 md:px-6 py-2 md:py-4 font-bold text-text-primary"><div className="md:hidden text-xs text-text-tertiary uppercase mb-1">Evento</div>{row.eventName}</td>
                              <td className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-text-tertiary">{row.eventStatus}</td>
                              <td className="px-6 py-4 font-bold text-brand-primary">{formatMoney(row.income, report?.summary?.currency)}</td>
                              <td className="px-6 py-4 font-semibold">{formatMoney(row.pendingCollection, report?.summary?.currency)}</td>
                              <td className="px-6 py-4 font-bold">{formatCount(row.ticketsSold)}</td>
                              <td className="px-6 py-4 text-text-tertiary">{formatMoney(row.averagePerRegistration, report?.summary?.currency, 2)}</td>
                            </tr>
                          );
                        })}
                        {rowVirtualizer.getVirtualItems().length > 0 && (
                          <tr style={{ height: `${rowVirtualizer.getTotalSize() - rowVirtualizer.getVirtualItems()[rowVirtualizer.getVirtualItems().length - 1].end}px` }} />
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )}
          </>
        ) : null}
      </main>
    </div>
  );
}

