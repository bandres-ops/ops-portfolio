import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BarChart3, CalendarDays, Clock3, GitCompare, ScanLine, Ticket, TrendingUp, UsersRound } from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { FeatureGate } from '../components/entitlements/FeatureGate';
import { PageHeader } from '../components/ui/PageHeader';
import { PageLoader } from '../components/ui/PageLoader';
import PageErrorBanner from '../components/PageErrorBanner';
import api from '../services/api';
import { FEATURE_CODES } from '../services/featureEntitlementService';
import { formatFinanceBuckets } from '../utils/financeMoney';

const tabs = [
  { id: 'summary', label: 'Resumen', icon: BarChart3 },
  { id: 'comparison', label: 'Comparativa', icon: GitCompare },
  { id: 'sales', label: 'Ventas', icon: Clock3 },
  { id: 'checkin', label: 'Check-in', icon: ScanLine },
  { id: 'operations', label: 'Operación', icon: TrendingUp },
];

const numberFormatter = new Intl.NumberFormat('es-AR');
const formatNumber = (value) => numberFormatter.format(Number(value || 0));
const formatMoney = (value, currency = 'ARS') => new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value || 0));
const currencyTotals = (rows, field) => {
  const totals = new Map();
  for (const row of rows) {
    const currency = String(row.currency || 'ARS').toUpperCase();
    totals.set(currency, Number(totals.get(currency) || 0) + Number(row[field] || 0));
  }
  return [...totals].sort(([left], [right]) => left.localeCompare(right)).map(([currency, amount]) => ({ currency, amount }));
};
function MoneyBreakdown({ rows }) {
  if (!rows?.length) return formatMoney(0, 'ARS');
  return <span className="block text-base leading-6">{formatFinanceBuckets(rows).map(({ currency, label }) => <span key={currency} className="block">{label}</span>)}</span>;
}
const formatHour = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || '') : `${String(date.getHours()).padStart(2, '0')}:00`;
};

function Panel({ title, subtitle, children }) {
  return <section className="rounded-xl border border-border bg-surface p-5"><div className="mb-5"><h2 className="font-semibold text-text-primary">{title}</h2>{subtitle && <p className="mt-1 text-xs text-text-secondary">{subtitle}</p>}</div>{children}</section>;
}

function EmptyPanel({ children = 'No hay datos suficientes para este evento.' }) {
  return <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed border-border text-sm text-text-muted">{children}</div>;
}

function MetricCard({ icon: Icon, label, value, detail }) {
  return <div className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"><span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary"><Icon size={24} strokeWidth={1.8} aria-hidden="true" /></span><div className="min-w-0"><p className="text-sm text-text-secondary">{label}</p><p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">{value}</p>{detail && <p className="mt-1 text-xs text-text-muted">{detail}</p>}</div></div>;
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-lg border border-border bg-input-background px-3 py-2 text-xs shadow-xl"><p className="mb-1 font-semibold text-text-primary">{label}</p>{payload.map((item) => <p key={item.dataKey} className="text-text-secondary">{item.name}: <span className="font-semibold text-text-primary">{item.dataKey === 'revenue' ? formatMoney(item.value) : formatNumber(item.value)}</span></p>)}</div>;
}

function SalesChart({ data }) {
  return <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#25292B" /><XAxis dataKey="label" tick={{ fill: '#929A9D', fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="sold" name="Vendidas" fill="#00E887" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>;
}

const TICKET_TYPE_COLORS = ['#00E887', '#6B8CFF', '#F0A51B', '#BE7CFF', '#FF7A59', '#34D3E8'];

function TicketTypeChart({ data }) {
  return <div className="h-64"><ResponsiveContainer width="100%" height="100%"><PieChart><Tooltip content={<ChartTooltip />} /><Legend verticalAlign="bottom" height={30} wrapperStyle={{ fontSize: 12, color: '#B6BFC2' }} /><Pie data={data} dataKey="sold" nameKey="ticketType" name="Entradas" cx="50%" cy="46%" innerRadius={56} outerRadius={88} paddingAngle={3}>{data.map((item, index) => <Cell key={item.ticketType} fill={TICKET_TYPE_COLORS[index % TICKET_TYPE_COLORS.length]} />)}</Pie></PieChart></ResponsiveContainer></div>;
}

function ThroughputChart({ data, peak }) {
  return <><div className="mb-4 rounded-lg bg-background p-4 text-sm text-text-secondary">Hora pico: <strong className="text-text-primary">{peak.label || 'Sin datos'}</strong> ({formatNumber(peak.checkIns)} check-ins)</div><div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#25292B" /><XAxis dataKey="label" tick={{ fill: '#929A9D', fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><Tooltip content={<ChartTooltip />} /><Line type="monotone" dataKey="checkIns" name="Check-ins" stroke="#00E887" strokeWidth={3} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div></>;
}

function ComparisonTable({ data }) {
  if (!data.length) return <EmptyPanel>No hay otros eventos para comparar.</EmptyPanel>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b border-border text-xs uppercase tracking-wide text-text-muted"><tr><th className="pb-3">Evento</th><th className="pb-3 text-right">Vendidas</th><th className="pb-3 text-right">Pagadas</th><th className="pb-3 text-right">Check-ins</th><th className="pb-3 text-right">Ingresos</th></tr></thead><tbody>{data.map((item) => <tr key={`${item.event_id}-${item.currency}`} className="border-b border-border-subtle"><td className="py-3 font-semibold text-text-primary">{item.name}<span className="ml-2 text-xs text-text-muted">{item.currency}</span></td><td className="py-3 text-right text-text-secondary">{formatNumber(item.sold)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(item.paid)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(item.checkIns)}</td><td className="py-3 text-right font-semibold text-text-primary">{formatMoney(item.revenue, item.currency)}</td></tr>)}</tbody></table></div>;
}

function ScannerTable({ data }) {
  if (!data.length) return <EmptyPanel>Todavía no hay check-ins registrados.</EmptyPanel>;
  return <div className="space-y-3">{data.map((item) => <div key={item.staff_id} className="flex items-center justify-between rounded-lg bg-background px-4 py-3"><span className="text-sm text-text-secondary">Staff {item.label}</span><span className="font-semibold text-text-primary">{formatNumber(item.checkIns)} check-ins</span></div>)}</div>;
}

export function AnalyticsContent({ eventId, section = null }) {
  const [data, setData] = useState(null);
  const [activeTab, setActiveTab] = useState(section || 'summary');
  const [error, setError] = useState('');

  useEffect(() => {
    if (section) setActiveTab(section);
  }, [section]);

  useEffect(() => {
    let cancelled = false;
    setError('');
    api.get(`/api/events/${eventId}/advanced-analytics`)
      .then((response) => { if (!cancelled) setData(response.data.data); })
      .catch((err) => { if (!cancelled) setError(err?.response?.data?.error?.message || 'No pudimos cargar los analytics avanzados.'); });
    return () => { cancelled = true; };
  }, [eventId]);

  const derived = useMemo(() => {
    const sales = data?.sales_by_hour || [];
    const ticketTypes = data?.sales_by_ticket_type || [];
    const throughput = data?.entry_throughput || [];
    const comparison = data?.event_comparison || [];
    const scanners = data?.scanner_performance || [];
    return {
      sales: [...sales.reduce((groups, item) => {
        const key = String(item.bucket);
        const current = groups.get(key) || { bucket: item.bucket, label: formatHour(item.bucket), sold: 0 };
        current.sold += Number(item.sold || 0);
        groups.set(key, current);
        return groups;
      }, new Map()).values()],
      revenueByCurrency: currencyTotals(sales, 'buyer_total'),
      ticketTypes: ticketTypes.map((item) => ({ ticketType: String(item.ticket_type || 'Sin tipo'), sold: Number(item.sold || 0) })),
      throughput: throughput.map((item) => ({ ...item, label: formatHour(item.bucket), checkIns: Number(item.check_ins || 0) })),
      comparison: comparison.map((item) => ({ ...item, sold: Number(item.sold || 0), paid: Number(item.paid || 0), checkIns: Number(item.check_ins || 0), revenue: Number(item.gross_ticket_value || 0) })),
      scanners: scanners.map((item) => ({ ...item, label: String(item.staff_id || '').slice(0, 8), checkIns: Number(item.check_ins || 0) })),
    };
  }, [data]);

  if (error) return <PageErrorBanner message={error} onRetry={() => window.location.reload()} />;
  if (!data) return <PageLoader text="Actualizando reporte…" detail="Calculando métricas y tendencias." variant="chart" />;

  const totalSold = derived.sales.reduce((sum, item) => sum + item.sold, 0);
  const totalCheckIns = derived.throughput.reduce((sum, item) => sum + item.checkIns, 0);
  const peakCheckIn = derived.throughput.reduce((peak, item) => (item.checkIns > peak.checkIns ? item : peak), { checkIns: 0 });
  const attendanceRate = totalSold > 0 ? Math.round((totalCheckIns / totalSold) * 100) : 0;

  return <div className="space-y-6">
    {!section && <PageHeader badge="PRO" title="Analytics avanzados" subtitle="Comparativas, ventas y operación basadas en datos reales de tu evento." />}
    {!section && <div className="flex gap-2 overflow-x-auto border-b border-border pb-1">{tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => setActiveTab(id)} className={`flex shrink-0 items-center gap-2 rounded-t-lg px-3 py-2 text-sm font-semibold transition-colors ${activeTab === id ? 'border-b-2 border-brand-primary text-brand-primary' : 'text-text-secondary hover:text-text-primary'}`}><Icon size={16} /> {label}</button>)}</div>}
    {activeTab === 'summary' && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard icon={Ticket} label="Entradas vendidas" value={formatNumber(totalSold)} detail="Ventas registradas" /><MetricCard icon={TrendingUp} label="Recaudación por moneda" value={<MoneyBreakdown rows={derived.revenueByCurrency} />} detail="Ingresos registrados" /><MetricCard icon={UsersRound} label="Presentes" value={formatNumber(totalCheckIns)} detail="Check-ins confirmados" /><MetricCard icon={CalendarDays} label="Asistencia" value={`${attendanceRate}%`} detail="Sobre entradas vendidas" /></div><div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]"><Panel title="Ventas por hora" subtitle="Entradas vendidas según el momento registrado.">{derived.sales.length ? <SalesChart data={derived.sales} /> : <EmptyPanel />}</Panel><Panel title="Distribución por tipo de entrada" subtitle="Cantidad de entradas vendidas por cada tipo configurado.">{derived.ticketTypes.length ? <TicketTypeChart data={derived.ticketTypes} /> : <EmptyPanel />}</Panel></div></>}
    {activeTab === 'comparison' && <Panel title="Comparativa entre eventos" subtitle="Los importes de cada evento permanecen separados por moneda."><ComparisonTable data={derived.comparison} /></Panel>}
    {activeTab === 'sales' && <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><MetricCard icon={Ticket} label="Entradas vendidas" value={formatNumber(totalSold)} /><MetricCard icon={TrendingUp} label="Recaudación por moneda" value={<MoneyBreakdown rows={derived.revenueByCurrency} />} /><MetricCard icon={Clock3} label="Horas con ventas" value={formatNumber(derived.sales.length)} /><MetricCard icon={BarChart3} label="Tipos de entrada" value={formatNumber(derived.ticketTypes.length)} /></div><div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]"><Panel title="Ventas por hora"><SalesChart data={derived.sales} /></Panel><Panel title="Composición de entradas" subtitle="Compará el peso de cada tipo de entrada en las ventas.">{derived.ticketTypes.length ? <TicketTypeChart data={derived.ticketTypes} /> : <EmptyPanel />}</Panel></div></>}
    {activeTab === 'checkin' && <><div className="grid gap-3 sm:grid-cols-3"><MetricCard icon={Ticket} label="Entradas vendidas" value={formatNumber(totalSold)} /><MetricCard icon={UsersRound} label="Presentes" value={formatNumber(totalCheckIns)} /><MetricCard icon={CalendarDays} label="Tasa de asistencia" value={`${attendanceRate}%`} /></div><div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,0.8fr)]"><Panel title="Asistencia en el tiempo" subtitle="Cantidad de ingresos registrados por hora.">{derived.throughput.length ? <ThroughputChart data={derived.throughput} peak={peakCheckIn} /> : <EmptyPanel>No hay check-ins registrados.</EmptyPanel>}</Panel><aside className="rounded-xl border border-border bg-surface p-5"><h2 className="text-lg font-semibold text-text-primary">Atención</h2><p className="mt-1 text-sm text-text-secondary">Lectura del evento actual.</p><div className="mt-5 space-y-3"><div className="rounded-xl border border-border-subtle bg-background/60 p-4"><p className="text-3xl font-bold text-text-primary">{formatNumber(Math.max(totalSold - totalCheckIns, 0))}</p><p className="mt-1 text-sm text-text-secondary">personas aún no hicieron check-in</p></div><div className="rounded-xl border border-border-subtle bg-background/60 p-4"><p className="text-3xl font-bold text-text-primary">{attendanceRate}%</p><p className="mt-1 text-sm text-text-secondary">asistió al evento</p></div></div></aside></div></>}
    {activeTab === 'operations' && <Panel title="Rendimiento de scanners" subtitle="Check-ins agrupados por staff según los scans persistidos."><ScannerTable data={derived.scanners} /></Panel>}
  </div>;
}

export default function AdvancedAnalyticsPage() {
  const { eventId } = useParams();
  return <FeatureGate eventId={eventId} feature={FEATURE_CODES.ADVANCED_ANALYTICS} title="Analytics avanzados" description="Compará eventos, analizá ventas y entendé el rendimiento operativo con datos reales de IdentifiKTe."><div className="flex h-screen bg-background relative page-transition-enter overflow-hidden"><main className="flex-1 min-w-0 overflow-y-auto p-5 md:p-8 relative z-10 custom-scrollbar"><AnalyticsContent eventId={eventId} /></main></div></FeatureGate>;
}
