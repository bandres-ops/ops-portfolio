import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BarChart3, Clock3, GitCompare, ScanLine } from 'lucide-react';
import { Sidebar } from '../components/layout/Sidebar';
import { FeatureGate } from '../components/entitlements/FeatureGate';
import { PageHeader } from '../components/ui/PageHeader';
import { PageLoader } from '../components/ui/PageLoader';
import PageErrorBanner from '../components/PageErrorBanner';
import api from '../services/api';

function AnalyticsContent({ eventId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get(`/api/events/${eventId}/advanced-analytics`).then((response) => setData(response.data.data)).catch((err) => setError(err?.response?.data?.error?.message || 'No pudimos cargar los analytics avanzados.')); }, [eventId]);
  if (error) return <PageErrorBanner message={error} onRetry={() => window.location.reload()} />;
  if (!data) return <PageLoader text="Cargando analytics avanzados..." />;
  const cards = [
    { label: 'Eventos comparables', value: data.event_comparison?.length || 0, icon: GitCompare },
    { label: 'Ventas por hora', value: data.sales_by_hour?.length || 0, icon: Clock3 },
    { label: 'Registros de ingreso', value: data.entry_throughput?.reduce((sum, item) => sum + Number(item.check_ins || 0), 0) || 0, icon: ScanLine },
  ];
  return <div className="space-y-6"><PageHeader badge="PRO" title="Analytics avanzados" subtitle="Comparativas y comportamiento operativo basado en datos reales del evento." /><div className="grid gap-4 sm:grid-cols-3">{cards.map(({ label, value, icon: Icon }) => <div key={label} className="rounded-xl border border-border bg-surface p-5"><Icon size={20} className="text-brand-primary" /><p className="mt-4 text-2xl font-bold text-text-primary">{value}</p><p className="text-sm text-text-secondary">{label}</p></div>)}</div><div className="grid gap-6 lg:grid-cols-2"><section className="rounded-xl border border-border bg-surface p-5"><h2 className="flex items-center gap-2 font-semibold text-text-primary"><BarChart3 size={18} /> Comparación entre eventos</h2><div className="mt-4 space-y-2">{data.event_comparison?.length ? data.event_comparison.map((item) => <div key={item.event_id} className="flex justify-between border-b border-border-subtle py-2 text-sm"><span className="text-text-secondary">{item.name}</span><span className="font-semibold text-text-primary">{item.paid || 0} pagadas</span></div>) : <p className="text-sm text-text-muted">No hay otros eventos para comparar.</p>}</div></section><section className="rounded-xl border border-border bg-surface p-5"><h2 className="font-semibold text-text-primary">Rendimiento de scanners</h2><div className="mt-4 space-y-2">{data.scanner_performance?.length ? data.scanner_performance.map((item) => <div key={item.staff_id} className="flex justify-between border-b border-border-subtle py-2 text-sm"><span className="text-text-secondary">Staff {String(item.staff_id).slice(0, 8)}</span><span className="font-semibold text-text-primary">{item.check_ins}</span></div>) : <p className="text-sm text-text-muted">Todavía no hay check-ins registrados.</p>}</div></section></div></div>;
}

export default function AdvancedAnalyticsPage() {
  const { eventId } = useParams();
  return <FeatureGate eventId={eventId} feature="ADVANCED_ANALYTICS" title="Analytics avanzados" description="Compará eventos, analizá el ritmo de ventas y entendé el rendimiento operativo con IdentifiKTe Pro."><div className="flex h-screen bg-background relative page-transition-enter overflow-hidden"><Sidebar eventId={eventId} /><main className="flex-1 min-w-0 overflow-y-auto p-5 md:p-8 relative z-10 custom-scrollbar"><AnalyticsContent eventId={eventId} /></main></div></FeatureGate>;
}
