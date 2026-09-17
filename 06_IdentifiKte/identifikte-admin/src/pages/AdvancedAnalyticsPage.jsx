import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BarChart3, Clock3, GitCompare, ScanLine, TrendingUp } from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { FeatureGate } from '../components/entitlements/FeatureGate';
import { PageHeader } from '../components/ui/PageHeader';
import { PageLoader } from '../components/ui/PageLoader';
import PageErrorBanner from '../components/PageErrorBanner';
import api from '../services/api';
import { FEATURE_CODES } from '../services/featureEntitlementService';

const tabs = [
  { id: 'summary', label: 'Resumen', icon: BarChart3 },
  { id: 'comparison', label: 'Comparativa', icon: GitCompare },
  { id: 'sales', label: 'Ventas', icon: Clock3 },
  { id: 'checkin', label: 'Check-in', icon: ScanLine },
  { id: 'operations', label: 'Operación', icon: TrendingUp },
];

const numberFormatter = new Intl.NumberFormat('es-AR');
const moneyFormatter = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const formatNumber = (value) => numberFormatter.format(Number(value || 0));
const formatMoney = (value) => moneyFormatter.format(Number(value || 0));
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

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-lg border border-border bg-input-background px-3 py-2 text-xs shadow-xl"><p className="mb-1 font-semibold text-text-primary">{label}</p>{payload.map((item) => <p key={item.dataKey} className="text-text-secondary">{item.name}: <span className="font-semibold text-text-primary">{item.dataKey === 'revenue' ? formatMoney(item.value) : formatNumber(item.value)}</span></p>)}</div>;
}

function SalesChart({ data }) {
  return <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#25292B" /><XAxis dataKey="label" tick={{ fill: '#929A9D', fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="sold" name="Vendidas" fill="#00E887" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>;
}

function PaymentStatusChart({ data }) {
  return <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#25292B" /><XAxis dataKey="label" tick={{ fill: '#929A9D', fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><Tooltip content={<ChartTooltip />} /><Bar dataKey="paid" name="Pagadas" stackId="status" fill="#00E887" radius={[4, 4, 0, 0]} /><Bar dataKey="pending" name="Pendientes" stackId="status" fill="#F0A51B" /><Bar dataKey="failed" name="Fallidas" stackId="status" fill="#FF5D5D" /><Bar dataKey="refunded" name="Reembolsadas" stackId="status" fill="#6B8CFF" /></BarChart></ResponsiveContainer></div>;
}

function ThroughputChart({ data, peak }) {
  return <><div className="mb-4 rounded-lg bg-background p-4 text-sm text-text-secondary">Hora pico: <strong className="text-text-primary">{peak.label || 'Sin datos'}</strong> ({formatNumber(peak.checkIns)} check-ins)</div><div className="h-72"><ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#25292B" /><XAxis dataKey="label" tick={{ fill: '#929A9D', fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fill: '#929A9D', fontSize: 10 }} /><Tooltip content={<ChartTooltip />} /><Line type="monotone" dataKey="checkIns" name="Check-ins" stroke="#00E887" strokeWidth={3} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div></>;
}

function ComparisonTable({ data }) {
  if (!data.length) return <EmptyPanel>No hay otros eventos para comparar.</EmptyPanel>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b border-border text-xs uppercase tracking-wide text-text-muted"><tr><th className="pb-3">Evento</th><th className="pb-3 text-right">Vendidas</th><th className="pb-3 text-right">Pagadas</th><th className="pb-3 text-right">Check-ins</th><th className="pb-3 text-right">Ingresos</th></tr></thead><tbody>{data.map((item) => <tr key={item.event_id} className="border-b border-border-subtle"><td className="py-3 font-semibold text-text-primary">{item.name}</td><td className="py-3 text-right text-text-secondary">{formatNumber(item.sold)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(item.paid)}</td><td className="py-3 text-right text-text-secondary">{formatNumber(item.checkIns)}</td><td className="py-3 text-right font-semibold text-text-primary">{formatMoney(item.revenue)}</td></tr>)}</tbody></table></div>;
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
    const paymentStatus = data?.payment_status_by_hour || [];
    const throughput = data?.entry_throughput || [];
    const comparison = data?.event_comparison || [];
    const scanners = data?.scanner_performance || [];
    return {
      sales: sales.map((item) => ({ ...item, label: formatHour(item.bucket), sold: Number(item.sold || 0), revenue: Number(item.buyer_total || item.gross_ticket_value || 0) })),
      paymentStatus: paymentStatus.map((item) => ({ ...item, label: formatHour(item.bucket), paid: Number(item.paid || 0), pending: Number(item.pending || 0), failed: Number(item.failed || 0), refunded: Number(item.refunded || 0) })),
      throughput: throughput.map((item) => ({ ...item, label: formatHour(item.bucket), checkIns: Number(item.check_ins || 0) })),
      comparison: comparison.map((item) => ({ ...item, sold: Number(item.sold || 0), paid: Number(item.paid || 0), checkIns: Number(item.check_ins || 0), revenue: Number(item.gross_ticket_value || 0) })),
      scanners: scanners.map((item) => ({ ...item, label: String(item.staff_id || '').slice(0, 8), checkIns: Number(item.check_ins || 0) })),
    };
  }, [data]);

  if (error) return <PageErrorBanner message={error} onRetry={() => window.location.reload()} />;
  if (!data) return <PageLoader text="Cargando analytics avanzados..." />;

  const totalSold = derived.sales.reduce((sum, item) => sum + item.sold, 0);
  const totalRevenue = derived.sales.reduce((sum, item) => sum + item.revenue, 0);
  const totalCheckIns = derived.throughput.reduce((sum, item) => sum + item.checkIns, 0);
  const peakCheckIn = derived.throughput.reduce((peak, item) => (item.checkIns > peak.checkIns ? item : peak), { checkIns: 0 });

  return <div className="space-y-6">
    {!section && <PageHeader badge="PRO" title="Analytics avanzados" subtitle="Comparativas, ventas y operación basadas en datos reales de tu evento." />}
    {!section && <div className="flex gap-2 overflow-x-auto border-b border-border pb-1">{tabs.map(({ id, label, icon: Icon }) => <button key={id} type="button" onClick={() => setActiveTab(id)} className={`flex shrink-0 items-center gap-2 rounded-t-lg px-3 py-2 text-sm font-semibold transition-colors ${activeTab === id ? 'border-b-2 border-brand-primary text-brand-primary' : 'text-text-secondary hover:text-text-primary'}`}><Icon size={16} /> {label}</button>)}</div>}
    {activeTab === 'summary' && <><div className="grid gap-4 sm:grid-cols-3"><div className="rounded-xl border border-border bg-surface p-5"><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Ventas registradas</p><p className="mt-3 text-2xl font-bold text-text-primary">{formatNumber(totalSold)}</p><p className="mt-1 text-xs text-text-secondary">Distribución por hora</p></div><div className="rounded-xl border border-border bg-surface p-5"><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Ingresos</p><p className="mt-3 text-2xl font-bold text-text-primary">{formatMoney(totalRevenue)}</p><p className="mt-1 text-xs text-text-secondary">Buyer total disponible</p></div><div className="rounded-xl border border-border bg-surface p-5"><p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Check-ins</p><p className="mt-3 text-2xl font-bold text-text-primary">{formatNumber(totalCheckIns)}</p><p className="mt-1 text-xs text-text-secondary">Throughput registrado</p></div></div><div className="grid gap-6 lg:grid-cols-2"><Panel title="Ventas por hora" subtitle="Entradas vendidas según el momento registrado.">{derived.sales.length ? <SalesChart data={derived.sales} /> : <EmptyPanel />}</Panel><Panel title="Estado de cobros por hora" subtitle="Pagadas, pendientes, fallidas y reembolsadas según el estado registrado.">{derived.paymentStatus.length ? <PaymentStatusChart data={derived.paymentStatus} /> : <EmptyPanel />}</Panel></div></>}
    {activeTab === 'comparison' && <Panel title="Comparativa entre eventos" subtitle="Otros eventos de la misma organización, calculados por el backend."><ComparisonTable data={derived.comparison} /></Panel>}
    {activeTab === 'sales' && <div className="grid gap-6 lg:grid-cols-2"><Panel title="Ventas por hora"><SalesChart data={derived.sales} /></Panel><Panel title="Estado de cobros por hora"><PaymentStatusChart data={derived.paymentStatus} /></Panel></div>}
    {activeTab === 'checkin' && <Panel title="Throughput de check-in" subtitle="Cantidad de ingresos registrados por hora.">{derived.throughput.length ? <ThroughputChart data={derived.throughput} peak={peakCheckIn} /> : <EmptyPanel>No hay check-ins registrados.</EmptyPanel>}</Panel>}
    {activeTab === 'operations' && <Panel title="Rendimiento de scanners" subtitle="Check-ins agrupados por staff según los scans persistidos."><ScannerTable data={derived.scanners} /></Panel>}
  </div>;
}

export default function AdvancedAnalyticsPage() {
  const { eventId } = useParams();
  return <FeatureGate eventId={eventId} feature={FEATURE_CODES.ADVANCED_ANALYTICS} title="Analytics avanzados" description="Compará eventos, analizá ventas y entendé el rendimiento operativo con datos reales de IdentifiKTe."><div className="flex h-screen bg-background relative page-transition-enter overflow-hidden"><main className="flex-1 min-w-0 overflow-y-auto p-5 md:p-8 relative z-10 custom-scrollbar"><AnalyticsContent eventId={eventId} /></main></div></FeatureGate>;
}
