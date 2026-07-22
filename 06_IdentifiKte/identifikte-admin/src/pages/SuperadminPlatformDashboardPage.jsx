import { useEffect, useState } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
import { Card, CardContent } from '../components/ui/Card';
import { Loader } from '../components/ui/Loader';
import {
  DollarSign,
  TrendingUp,
  Building2,
  Calendar,
  Ticket,
  PercentCircle,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';

const formatMoney = (value) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));

const StatCard = ({ icon: Icon, label, value, note, colorClass, bgClass }) => (
  <Card elevated hover className={`group border border-border-subtle hover:shadow-md transition-all duration-300 bg-surface-base`}>
    <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between mb-2">
        <div className="text-sm font-medium text-text-secondary tracking-wide uppercase pr-2">{label}</div>
        <div className={`p-2 rounded-lg flex items-center justify-center ${bgClass} ${colorClass}`}>
          <Icon size={20} strokeWidth={2} />
        </div>
      </div>
      <div>
        <div className="text-3xl font-bold text-text-primary tracking-tight mb-1">{value}</div>
        {note && <div className="text-xs font-semibold text-text-tertiary mt-1">{note}</div>}
      </div>
    </CardContent>
  </Card>
);

function CommissionsChart({ items }) {
  if (!items || items.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-border-default rounded-xl bg-surface-base text-text-secondary text-sm">
        Sin datos mensuales
      </div>
    );
  }

  const data = items.map(item => ({
    name: item.label,
    'Comisiones cobradas': item.commissions,
    'Comisiones pendientes': item.commissionsPending,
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
              <span className="text-sm font-bold text-text-primary">{formatMoney(entry.value)}</span>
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
        <AreaChart data={data} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
          <defs>
            <linearGradient id="colorComm" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10B981" stopOpacity={0.3}/>
              <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
            </linearGradient>
            <linearGradient id="colorCommPending" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3}/>
              <stop offset="95%" stopColor="#F59E0B" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12, fontWeight: 500 }} dy={10} className="capitalize" />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} tickFormatter={(v) => `$${v > 1000 ? (v/1000).toFixed(0) + 'k' : v}`} dx={-10} />
          <Tooltip content={<CustomTooltip />} />
          <Legend wrapperStyle={{ paddingTop: '20px' }} iconType="circle" />
          <Area type="monotone" dataKey="Comisiones cobradas" stroke="#10B981" strokeWidth={3} fillOpacity={1} fill="url(#colorComm)" activeDot={{ r: 6, strokeWidth: 0, fill: '#10B981' }} />
          <Area type="monotone" dataKey="Comisiones pendientes" stroke="#F59E0B" strokeWidth={3} fillOpacity={1} fill="url(#colorCommPending)" activeDot={{ r: 6, strokeWidth: 0, fill: '#F59E0B' }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function SuperadminPlatformDashboardPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/superadmin/platform-dashboard');
      setData(res.data.data);
    } catch (err) {
      const message = err.response?.data?.error?.message || 'No se pudo cargar el dashboard de plataforma.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  return (
    <div className="flex h-screen bg-surface-overlay overflow-hidden">
      <Sidebar />
      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="mb-8">
          <div className="inline-block px-3 py-1 bg-brand-primary/10 text-brand-primary text-xs font-bold uppercase tracking-widest rounded-full mb-3">
            Reporte de plataforma
          </div>
          <h1 className="text-3xl font-black tracking-tight text-text-primary">Dashboard del SaaS</h1>
          <p className="text-text-secondary mt-1.5 font-medium">
            Ingresos globales de la plataforma: suscripciones + comisiones por entrada.
          </p>
        </div>

        <PageErrorBanner message={error} onRetry={loadData} />

        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader size="lg" />
          </div>
        ) : data && (
          <>
            {/* Top KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
              <StatCard
                icon={DollarSign}
                label="MRR (Suscripciones)"
                value={formatMoney(data.mrr)}
                note="Ingreso mensual recurrente"
                colorClass="text-brand-primary"
                bgClass="bg-brand-primary/10"
              />
              <StatCard
                icon={TrendingUp}
                label="Comisiones cobradas"
                value={formatMoney(data.commissions.collected)}
                note={`Volumen total: ${formatMoney(data.commissions.totalVolumePaid)}`}
                colorClass="text-semantic-success"
                bgClass="bg-semantic-success/10"
              />
              <StatCard
                icon={PercentCircle}
                label="Comisiones pendientes"
                value={formatMoney(data.commissions.pending)}
                note={`Volumen pendiente: ${formatMoney(data.commissions.totalVolumePending)}`}
                colorClass="text-semantic-warning"
                bgClass="bg-semantic-warning/10"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              <StatCard
                icon={Building2}
                label="Organizaciones"
                value={data.counts.organizations}
                colorClass="text-purple-600"
                bgClass="bg-purple-600/10"
              />
              <StatCard
                icon={Calendar}
                label="Eventos activos"
                value={data.counts.activeEvents}
                note={`${data.counts.totalEvents} totales`}
                colorClass="text-blue-600"
                bgClass="bg-blue-600/10"
              />
              <StatCard
                icon={Ticket}
                label="Entradas vendidas"
                value={data.commissions.totalTicketsSold.toLocaleString('es-AR')}
                note={`${data.commissions.totalTicketsPending} pendientes`}
                colorClass="text-cyan-600"
                bgClass="bg-cyan-600/10"
              />
            </div>

            {/* Ingreso total de la plataforma */}
            <Card className="p-6 lg:p-8 mb-8 border-l-4 border-brand-primary">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-bold text-text-secondary uppercase tracking-wider mb-1">Ingreso total de la plataforma</h2>
                  <div className="text-4xl font-black text-text-primary">
                    {formatMoney(data.mrr + data.commissions.collected)}
                  </div>
                  <p className="text-sm text-text-tertiary mt-1">MRR + Comisiones cobradas</p>
                </div>
                <div className="flex gap-6">
                  <div className="text-center">
                    <div className="text-2xl font-bold text-semantic-success">{formatMoney(data.mrr)}</div>
                    <div className="text-xs font-semibold text-text-tertiary uppercase">Suscripciones</div>
                  </div>
                  <div className="text-center">
                    <div className="text-2xl font-bold text-brand-primary">{formatMoney(data.commissions.collected)}</div>
                    <div className="text-xs font-semibold text-text-tertiary uppercase">Comisiones</div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Monthly chart */}
            <Card className="p-6 lg:p-8 mb-8">
              <h2 className="text-lg font-bold text-text-primary mb-1">Comisiones mensuales</h2>
              <p className="text-sm text-text-secondary mb-2">Evolución de comisiones cobradas y pendientes en los últimos 12 meses.</p>
              <CommissionsChart items={data.monthly} />
            </Card>

            {/* Organization ranking */}
            <Card className="p-6 lg:p-8">
              <h2 className="text-lg font-bold text-text-primary mb-1">Ranking de Organizaciones</h2>
              <p className="text-sm text-text-secondary mb-6">Ingresos generados para la plataforma por cada organización.</p>

              {data.organizationRanking.length === 0 ? (
                <div className="flex items-center justify-center h-32 border border-dashed border-border-default rounded-xl bg-surface-base text-text-secondary text-sm">
                  Sin organizaciones registradas
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface-base text-xs uppercase text-text-tertiary">
                      <tr>
                        <th className="px-4 py-3">#</th>
                        <th className="px-4 py-3">Organización</th>
                        <th className="px-4 py-3">Plan</th>
                        <th className="px-4 py-3 text-center">% Fee</th>
                        <th className="px-4 py-3 text-center">Eventos</th>
                        <th className="px-4 py-3 text-right">Volumen vendido</th>
                        <th className="px-4 py-3 text-right">Ingreso plataforma</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {data.organizationRanking.map((org, i) => (
                        <tr key={org.orgId} className="hover:bg-surface-elevated transition-colors">
                          <td className="px-4 py-3 font-bold text-text-tertiary">{i + 1}</td>
                          <td className="px-4 py-3 font-semibold text-text-primary">{org.orgName}</td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-0.5 bg-surface-overlay rounded text-xs font-bold text-text-secondary">{org.planName}</span>
                          </td>
                          <td className="px-4 py-3 text-center font-medium">{org.feePercent}%</td>
                          <td className="px-4 py-3 text-center font-medium">{org.eventCount}</td>
                          <td className="px-4 py-3 text-right font-semibold">{formatMoney(org.totalVolume)}</td>
                          <td className="px-4 py-3 text-right font-bold text-semantic-success">{formatMoney(org.platformRevenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
