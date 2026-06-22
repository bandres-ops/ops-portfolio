import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import api from '../services/api';
import { downloadResponseFile } from '../services/download';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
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
import './FinancialDashboardPage.css';

const numberFormatter = new Intl.NumberFormat('es-AR');

const formatMoney = (value, maximumFractionDigits = 0) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits,
  }).format(Number(value || 0));

const formatCount = (value) => numberFormatter.format(Number(value || 0));

const StatCard = ({ icon: Icon, label, value, note, accent = '#2563EB' }) => (
  <article className="finance-stat-card">
    <div className="finance-stat-icon" style={{ background: `${accent}18`, color: accent }}>
      <Icon size={20} />
    </div>
    <div className="finance-stat-copy">
      <div className="finance-stat-label">{label}</div>
      <div className="finance-stat-value">{value}</div>
      {note ? <div className="finance-stat-note">{note}</div> : null}
    </div>
  </article>
);

const SectionCard = ({ title, subtitle, children, className = '' }) => (
  <section className={`finance-section card ${className}`.trim()}>
    <div className="finance-section-header">
      <div>
        <h2 className="finance-section-title">{title}</h2>
        {subtitle ? <p className="finance-section-subtitle">{subtitle}</p> : null}
      </div>
    </div>
    {children}
  </section>
);

const formatMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return new Intl.DateTimeFormat('es-AR', {
    month: 'short',
    year: 'numeric',
  }).format(date).replace('.', '');
};

function MetricBars({
  items,
  labelKey,
  valueKey,
  noteKey,
  noteFormatter,
  color = '#2563EB',
  emptyLabel = 'Sin datos',
}) {
  const maxValue = Math.max(...items.map((item) => Number(item[valueKey] || 0)), 1);

  if (items.length === 0) {
    return <div className="finance-empty-chart">{emptyLabel}</div>;
  }

  return (
    <div className="finance-bar-list">
      {items.map((item) => {
        const value = Number(item[valueKey] || 0);
        const width = Math.max((value / maxValue) * 100, value > 0 ? 8 : 0);

        return (
          <div key={String(item[labelKey])} className="finance-bar-row">
            <div className="finance-bar-meta">
              <span className="finance-bar-label">{item[labelKey]}</span>
              {noteKey ? (
                <span className="finance-bar-note">
                  {noteFormatter ? noteFormatter(item[noteKey], item) : item[noteKey]}
                </span>
              ) : null}
            </div>
            <div className="finance-bar-track">
              <div className="finance-bar-fill" style={{ width: `${width}%`, background: color }} />
            </div>
            <div className="finance-bar-value">{formatMoney(value)}</div>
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
    return <div className="finance-empty-chart">Sin datos mensuales</div>;
  }

  return (
    <div className="monthly-chart">
      <div className="monthly-legend">
        <span><i className="legend-dot income" />Ingresos cobrados</span>
        <span><i className="legend-dot pending" />Pendientes</span>
      </div>
      <div className="monthly-list">
        {items.map((item) => {
          const incomeWidth = Math.max((Number(item.income || 0) / maxValue) * 100, item.income > 0 ? 8 : 0);
          const pendingWidth = Math.max((Number(item.pendingCollection || 0) / maxValue) * 100, item.pendingCollection > 0 ? 8 : 0);

          return (
            <div key={item.month} className="monthly-row">
              <div className="monthly-label">{item.label || formatMonthLabel(item.month)}</div>
              <div className="monthly-bars">
                <div className="monthly-bar-line">
                  <div className="monthly-bar-track">
                    <div className="monthly-bar-fill income" style={{ width: `${incomeWidth}%` }} />
                  </div>
                  <span className="monthly-bar-value">{formatMoney(item.income)}</span>
                </div>
                <div className="monthly-bar-line">
                  <div className="monthly-bar-track">
                    <div className="monthly-bar-fill pending" style={{ width: `${pendingWidth}%` }} />
                  </div>
                  <span className="monthly-bar-value">{formatMoney(item.pendingCollection)}</span>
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
    <div className="layout finance-layout">
      <Sidebar eventId={eventId} />
      <main className="main-content finance-main">
        <div className="finance-hero">
          <div>
            <p className="finance-eyebrow">{isEventView ? 'Reporte del evento' : 'Reporte global'}</p>
            <h1 className="page-title">{scopeTitle}</h1>
            <p className="page-subtitle">{scopeSubtitle}</p>
          </div>
          <div className="finance-hero-actions">
            <div className="finance-hero-badge">
              <ArrowUpRight size={16} />
              <span>{isEventView ? 'Acceso por evento' : 'Vista consolidada'}</span>
            </div>
            {!isEventView && (
              <div className="finance-export-actions">
                <button className="btn-secondary finance-export-btn" onClick={() => handleExport('csv')} disabled={Boolean(exporting)}>
                  <Download size={15} />
                  CSV
                </button>
                <button className="btn-secondary finance-export-btn" onClick={() => handleExport('xlsx')} disabled={Boolean(exporting)}>
                  <Download size={15} />
                  XLSX
                </button>
              </div>
            )}
          </div>
        </div>

        <PageErrorBanner
          message={error}
          onRetry={() => setRefreshKey((value) => value + 1)}
        />

        {loading ? (
          <div className="loading-state">Cargando dashboard financiero...</div>
        ) : report ? (
          <>
            <section className="finance-stats-grid">
              <StatCard
                icon={DollarSign}
                label="Ingresos totales"
                value={formatMoney(report.summary.totalIncome)}
                note="Cobrado en el rango disponible"
                accent="#0EA5E9"
              />
              <StatCard
                icon={CalendarDays}
                label={displayEventLabel}
                value={displayEventIncome}
                note={displayEventNote}
                accent="#2563EB"
              />
              <StatCard
                icon={Wallet}
                label="Pendientes de cobro"
                value={formatMoney(report.summary.pendingCollection)}
                note="Saldo esperado"
                accent="#F59E0B"
              />
              <StatCard
                icon={Ticket}
                label="Tickets vendidos"
                value={formatCount(report.summary.ticketsSold)}
                note="Pagados"
                accent="#10B981"
              />
              <StatCard
                icon={ReceiptText}
                label="Tickets pendientes"
                value={formatCount(report.summary.ticketsPending)}
                note="En espera de cobro"
                accent="#EF4444"
              />
              <StatCard
                icon={TrendingUp}
                label="Promedio por inscripción"
                value={formatMoney(report.summary.averagePerRegistration, 2)}
                note="Promedio de inscripciones pagas"
                accent="#7C3AED"
              />
            </section>

            <div className="finance-grid">
              <SectionCard
                title="Ingresos mensuales"
                subtitle="Evolución de cobros y pendientes en los últimos 12 meses."
                className="finance-section-wide"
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
                  color="#2563EB"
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
                  color="#10B981"
                  emptyLabel="No hay categorías para mostrar"
                />
              </SectionCard>
            </div>

            <section className="finance-table card">
              <div className="finance-section-header">
                <div>
                  <h2 className="finance-section-title">Detalle por evento</h2>
                  <p className="finance-section-subtitle">Ingresos, tickets vendidos y pendientes de los eventos incluidos.</p>
                </div>
              </div>

              {report.events.length === 0 ? (
                <div className="finance-empty-chart">Sin datos disponibles</div>
              ) : (
                <div className="finance-table-wrapper">
                  <table className="data-table finance-table-grid">
                    <thead>
                      <tr>
                        <th>Evento</th>
                        <th>Estado</th>
                        <th>Ingresos</th>
                        <th>Pendientes</th>
                        <th>Vendidos</th>
                        <th>Promedio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.events.map((row) => (
                        <tr key={row.eventId}>
                          <td className="finance-table-name">{row.eventName}</td>
                          <td className="finance-table-muted">{row.eventStatus}</td>
                          <td>{formatMoney(row.income)}</td>
                          <td>{formatMoney(row.pendingCollection)}</td>
                          <td>{formatCount(row.ticketsSold)}</td>
                          <td>{formatMoney(row.averagePerRegistration, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
