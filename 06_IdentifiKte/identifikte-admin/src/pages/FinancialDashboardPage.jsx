import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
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
  FileSpreadsheet,
  FileText
} from 'lucide-react';
import { PageLoader } from '../components/ui/PageLoader';
import { StatStrip } from '../components/ui/StatStrip';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';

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

const formatMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return new Intl.DateTimeFormat('es-AR', { month: 'short', year: 'numeric' }).format(date).replace('.', '');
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
    <div className="flex flex-col gap-5">
      {items.map((item) => {
        const value = Number(item[valueKey] || 0);
        const width = Math.max((value / maxValue) * 100, value > 0 ? 4 : 0);

        return (
          <div key={String(item[labelKey])} className="grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-2 md:gap-4 items-center">
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-text-primary truncate" title={item[labelKey]}>{item[labelKey]}</span>
              {noteKey && (
                <span className="text-[11px] font-medium text-text-tertiary uppercase tracking-wider truncate mt-0.5">
                  {noteFormatter ? noteFormatter(item[noteKey], item) : item[noteKey]}
                </span>
              )}
            </div>
            <div className="h-1.5 bg-surface-input rounded-full overflow-hidden w-full hidden md:block">
              <div className={`h-full rounded-full transition-all duration-500 ease-out ${colorClass}`} style={{ width: `${width}%` }} />
            </div>
            <div className="text-[15px] font-bold text-text-primary whitespace-nowrap md:text-right">
              {formatMoney(value, currency)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MonthlyBars({ items, currency = 'ARS' }) {
  if (!items || items.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-border-default rounded-xl bg-surface-base text-text-secondary text-sm">
        Sin datos mensuales
      </div>
    );
  }

  const data = items.map(item => ({
    name: item.label || formatMonthLabel(item.month),
    'Cobrado': Number(item.income || 0),
    'Pendiente': Number(item.pendingCollection || 0),
  }));

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-surface-elevated p-4 border border-border-default rounded-xl shadow-2xl">
          <p className="font-bold text-text-primary mb-3 capitalize text-sm">{label}</p>
          {payload.map((entry, index) => (
            <div key={index} className="flex items-center justify-between gap-6 mb-1.5 last:mb-0">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                <span className="text-xs font-medium text-text-secondary">{entry.name}:</span>
              </div>
              <span className="text-sm font-bold text-text-primary">{formatMoney(entry.value, currency)}</span>
            </div>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="h-[300px] w-full mt-4">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="colorCobrado" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#00E887" stopOpacity={0.2}/>
              <stop offset="95%" stopColor="#00E887" stopOpacity={0}/>
            </linearGradient>
            <linearGradient id="colorPendiente" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#D99016" stopOpacity={0.2}/>
              <stop offset="95%" stopColor="#D99016" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#25292B" />
          <XAxis 
            dataKey="name" 
            axisLine={false} 
            tickLine={false} 
            tick={{ fill: '#929A9D', fontSize: 11, fontWeight: 500 }} 
            dy={15}
            className="capitalize"
          />
          <YAxis 
            axisLine={false} 
            tickLine={false} 
            tick={{ fill: '#929A9D', fontSize: 11, fontWeight: 500 }}
            tickFormatter={(value) => `$${value > 1000 ? (value/1000).toFixed(0) + 'k' : value}`}
            dx={-10}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#303538', strokeWidth: 1, strokeDasharray: '4 4' }} />
          <Legend wrapperStyle={{ paddingTop: '20px', fontSize: '12px', fontWeight: 500, color: '#929A9D' }} iconType="circle" />
          <Area 
            type="monotone" 
            dataKey="Cobrado" 
            stroke="#00E887" 
            strokeWidth={2}
            fillOpacity={1} 
            fill="url(#colorCobrado)" 
            activeDot={{ r: 5, strokeWidth: 0, fill: '#00E887' }}
          />
          <Area 
            type="monotone" 
            dataKey="Pendiente" 
            stroke="#D99016" 
            strokeWidth={2}
            fillOpacity={1} 
            fill="url(#colorPendiente)" 
            activeDot={{ r: 5, strokeWidth: 0, fill: '#D99016' }}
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
  const [exporting, setExporting] = useState('');
  const parentRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count: report?.events?.length || 0,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 5,
  });

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const fetchReport = async () => {
      setLoading(true);
      setError('');
      try {
        let url = isEventView ? `/api/events/${eventId}/finance-dashboard` : '/api/superadmin/owner-finance-dashboard';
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
    return () => { cancelled = true; };
  }, [eventId, isEventView, refreshKey, toast]);

  const scopeTitle = isEventView ? 'Dashboard financiero' : 'Reporte financiero global';
  const scopeSubtitle = isEventView
    ? 'Resumen operativo y financiero del evento'
    : 'Lectura consolidada de ingresos, cobranzas y entradas de todos los eventos.';

  const topEvent = report?.topEvent || null;
  const categoryCards = useMemo(() => (report?.ticketCategories || []).slice(0, 8), [report]);
  const monthlyCards = report?.monthly || [];

  const handleExport = async (format) => {
    if (isEventView) return;

    setExporting(format);
    try {
      const exportUrl = '/api/superadmin/owner-finance-dashboard/export';
      const initResponse = await api.get(exportUrl, {
        params: { page: 1, limit: 100, format },
      });

      const jobId = initResponse.data?.data?.jobId;
      if (!jobId) throw new Error('No se recibió el ID del trabajo de exportación');

      toast.success(initResponse.data?.message || 'Exportación iniciada');

      const checkStatus = async () => {
        try {
          const statusRes = await api.get(`/api/superadmin/finance-export/status/${jobId}`);
          const job = statusRes.data?.data;

          if (job?.status === 'completed' && job?.fileUrl) {
            setExporting('');
            toast.success('Reporte generado. Descargando...');
            window.location.href = job.fileUrl;
            return;
          }

          if (job?.status === 'failed') {
            setExporting('');
            toast.error(job?.errorMessage || 'Falló la generación del reporte.');
            return;
          }
          setTimeout(checkStatus, 3000);
        } catch (err) {
          console.error(err);
          setExporting('');
          toast.error('Error verificando estado de exportación.');
        }
      };
      setTimeout(checkStatus, 2000);
    } catch (err) {
      console.error(err);
      const message = err.response?.data?.error?.message || err.message || 'No se pudo iniciar la exportación.';
      setError(message);
      toast.error(message);
      setExporting('');
    }
  };

  return (
    <div className="flex h-screen bg-surface-base page-transition-enter relative overflow-hidden">
      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      
      <Sidebar eventId={eventId} className="z-10" />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        
        {/* ── Header ── */}
        <PageHeader
          badge={isEventView ? 'Reporte del evento' : 'Reporte global'}
          title={<span className="text-white">{scopeTitle}</span>}
          subtitle={<span className="text-white/70">{scopeSubtitle}</span>}
          className="mb-8"
          actions={
            !isEventView && (
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="compact" className="bg-surface-overlay border-border-default hover:bg-surface-elevated text-white" onClick={() => handleExport('csv')} disabled={Boolean(exporting)}>
                  <FileText size={16} /> CSV
                </Button>
                <Button variant="secondary" size="compact" className="bg-surface-overlay border-border-default hover:bg-surface-elevated text-white" onClick={() => handleExport('xlsx')} disabled={Boolean(exporting)}>
                  <FileSpreadsheet size={16} /> XLSX
                </Button>
              </div>
            )
          }
        />

        <PageErrorBanner message={error} onRetry={() => setRefreshKey((value) => value + 1)} />

        {loading ? (
          <PageLoader text="Cargando dashboard financiero..." />
        ) : report ? (
          <>
            {/* ── Stat Strips ── */}
            <div className="flex flex-col gap-4 mb-8">
              <StatStrip
                items={[
                  { 
                    label: 'Recaudación actual', 
                    value: formatMoney(report.summary.totalIncome, report.summary.currency), 
                    meta: report.summary.feePercent ? `Neto: ${formatMoney(report.summary.totalIncome * (1 - report.summary.feePercent / 100), report.summary.currency)}` : null,
                    icon: DollarSign, 
                    color: 'success' 
                  },
                  { 
                    label: 'Ingreso proyectado', 
                    value: formatMoney((report.summary.projectedRevenue || 0) + (report.addons?.projected || 0), report.summary.currency), 
                    meta: `Base + Adicionales`,
                    icon: TrendingUp, 
                    color: 'metric' 
                  },
                  { 
                    label: 'Ingresos por adicionales', 
                    value: formatMoney(report.addons?.income || 0, report.summary.currency), 
                    meta: `Proyectado: ${formatMoney(report.addons?.projected || 0, report.summary.currency)}`,
                    icon: PlusCircle, 
                    color: 'info' 
                  }
                ]}
              />
              <StatStrip
                items={[
                  { 
                    label: 'Pendientes de cobro', 
                    value: formatMoney(report.summary.pendingCollection, report.summary.currency), 
                    meta: `${formatCount(report.summary.ticketsPending)} inscripciones en espera`,
                    icon: Wallet, 
                    color: 'warning' 
                  },
                  { 
                    label: 'Inscripciones pagadas', 
                    value: formatCount(report.summary.ticketsSold), 
                    meta: 'Con comprobante de pago',
                    icon: Ticket, 
                    color: 'success' 
                  },
                  { 
                    label: 'Ticket Promedio', 
                    value: formatMoney(report.summary.averagePerRegistration, report.summary.currency, 2), 
                    meta: 'Gasto promedio por persona',
                    icon: ReceiptText, 
                    color: 'default' 
                  }
                ]}
              />
            </div>

            {/* ── Main Layout ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
              {/* Chart (takes 2 columns) */}
              <div className="lg:col-span-2 bg-surface-overlay border border-border-default rounded-xl p-6">
                <div className="mb-6">
                  <h2 className="text-base font-semibold text-text-primary">Evolución mensual</h2>
                  <p className="text-xs text-text-secondary mt-1">Ingresos cobrados vs pendientes en los últimos 12 meses.</p>
                </div>
                <MonthlyBars items={monthlyCards} currency={report?.summary?.currency} />
              </div>

              {/* Categories Breakdown */}
              <div className="bg-surface-overlay border border-border-default rounded-xl p-6 flex flex-col">
                <div className="mb-6">
                  <h2 className="text-base font-semibold text-text-primary">Ingresos por categoría</h2>
                  <p className="text-xs text-text-secondary mt-1">Comparativa de facturación por tipo de entrada.</p>
                </div>
                <div className="flex-1">
                  {!isEventView || categoryCards.length === 0 ? (
                    <EmptyState 
                      icon={Ticket} 
                      title="Sin categorías" 
                      message="No hay desglose de categorías disponible." 
                      compact 
                    />
                  ) : (
                    <MetricBars
                      items={categoryCards}
                      labelKey="ticketCategory"
                      valueKey="income"
                      noteKey="averagePrice"
                      noteFormatter={(value) => `Promedio ${formatMoney(value, report?.summary?.currency, 2)}`}
                      colorClass="bg-brand-green"
                      currency={report?.summary?.currency}
                    />
                  )}
                </div>
              </div>
            </div>

            {/* ── Addons Table ── */}
            {report.addons?.details?.length > 0 && (
              <div className="bg-surface-overlay border border-border-default rounded-xl overflow-hidden mb-8 flex flex-col">
                <div className="p-5 border-b border-border-subtle bg-surface-elevated">
                  <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
                    <PlusCircle size={18} className="text-text-tertiary" />
                    Estado de Adicionales
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-surface-base border-b border-border-default">
                      <tr>
                        <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">Opción Extra</th>
                        <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">Disponibilidad</th>
                        <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">Recaudado</th>
                        <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider hidden sm:table-cell">Proyección Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {report.addons.details.map((addon, i) => {
                        const hasLimit = addon.limit != null;
                        const percentage = hasLimit && addon.limit > 0 ? Math.min(100, Math.round((addon.consumed / addon.limit) * 100)) : 0;
                        
                        return (
                          <tr key={i} className="hover:bg-surface-hover transition-colors">
                            <td className="px-5 py-4">
                              <div className="font-semibold text-text-primary mb-1">{addon.name}</div>
                              <span className="text-[11px] font-medium text-text-tertiary">
                                {formatMoney(addon.price, report?.summary?.currency)} c/u
                              </span>
                            </td>
                            <td className="px-5 py-4">
                              {hasLimit ? (
                                <div className="w-full max-w-[200px]">
                                  <div className="flex justify-between text-xs mb-1.5">
                                    <span className="font-semibold text-text-primary">{addon.consumed} vendidos</span>
                                    <span className="text-text-tertiary">de {addon.limit}</span>
                                  </div>
                                  <div className="w-full bg-surface-input rounded-full h-1.5 overflow-hidden">
                                    <div 
                                      className={`h-full rounded-full ${percentage >= 100 ? 'bg-semantic-error' : percentage >= 80 ? 'bg-semantic-warning' : 'bg-brand-primary'}`} 
                                      style={{ width: `${percentage}%` }}
                                    ></div>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 text-sm">
                                  <span className="text-text-primary font-semibold">{addon.consumed}</span>
                                  <span className="text-text-secondary">vendidos</span>
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-4 font-bold text-semantic-success">
                              {formatMoney(addon.income, report?.summary?.currency)}
                            </td>
                            <td className="px-5 py-4 text-text-secondary hidden sm:table-cell font-medium">
                              {hasLimit ? formatMoney(addon.projected, report?.summary?.currency) : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── Global Events Breakdown (Superadmin) ── */}
            {!isEventView && (
              <div className="bg-surface-overlay border border-border-default rounded-xl overflow-hidden flex flex-col">
                <div className="p-5 border-b border-border-subtle bg-surface-elevated">
                  <h2 className="text-base font-semibold text-text-primary">Detalle por evento</h2>
                  <p className="text-xs text-text-secondary mt-1">Ingresos y entradas vendidas globalmente.</p>
                </div>

                {report.events.length === 0 ? (
                  <EmptyState icon={CalendarDays} title="Sin eventos" message="No hay eventos para mostrar." compact />
                ) : (
                  <div className="overflow-x-auto" ref={parentRef} style={{ maxHeight: '400px' }}>
                    <table className="w-full text-sm text-left">
                      <thead className="bg-surface-base border-b border-border-default sticky top-0 z-10">
                        <tr>
                          <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">Evento</th>
                          <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider text-right">Inscripciones (Pagadas)</th>
                          <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider text-right">Pendientes</th>
                          <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider text-right">Recaudación</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                          const event = report.events[virtualRow.index];
                          return (
                            <tr
                              key={virtualRow.index}
                              ref={rowVirtualizer.measureElement}
                              data-index={virtualRow.index}
                              className="hover:bg-surface-hover transition-colors"
                            >
                              <td className="px-5 py-3 font-semibold text-text-primary">
                                {event.eventName}
                              </td>
                              <td className="px-5 py-3 text-right font-medium text-text-primary">
                                {formatCount(event.ticketsSold)}
                              </td>
                              <td className="px-5 py-3 text-right text-text-secondary">
                                {formatCount(event.ticketsPending)}
                              </td>
                              <td className="px-5 py-3 text-right font-bold text-semantic-success">
                                {formatMoney(event.income, report?.summary?.currency)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <EmptyState icon={TrendingUp} title="No hay datos" message="No se pudo cargar la información." />
        )}
      </main>
    </div>
  );
}
