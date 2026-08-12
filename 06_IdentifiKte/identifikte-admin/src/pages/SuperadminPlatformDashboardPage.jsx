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
  ComposedChart,
  Bar,
  Line,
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

const formatMoneyUSD = (value) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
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
  const [period, setPeriod] = useState(12);

  if (!items || items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[300px] bg-surface-base text-text-secondary text-sm rounded-xl">
        <TrendingUp size={32} className="mb-3 text-text-tertiary" />
        <p className="font-semibold text-text-primary">Todavía no hay datos suficientes</p>
        <p className="text-xs text-text-tertiary mt-1">El gráfico se generará al procesar pagos.</p>
      </div>
    );
  }

  let filteredItems = items;
  if (period !== 'all') {
    filteredItems = items.slice(-period);
  }

  const data = filteredItems.map(item => {
    const d = new Date(item.label);
    let name = item.label;
    if (!Number.isNaN(d.getTime())) {
      name = new Intl.DateTimeFormat('es-AR', { month: 'short', year: '2-digit' }).format(d).replace('.', '');
      name = name.charAt(0).toUpperCase() + name.slice(1);
    }
    return {
      name,
      'Cobradas': Number(item.commissions || 0),
      'Pendientes': Number(item.commissionsPending || 0),
    };
  });

  const allZero = data.every(d => d.Cobradas === 0 && d.Pendientes === 0);

  if (allZero && data.length > 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[300px] bg-surface-base text-text-secondary text-sm rounded-xl">
        <TrendingUp size={32} className="mb-3 text-text-tertiary" />
        <p className="font-semibold text-text-primary">Sin comisiones generadas</p>
        <p className="text-xs text-text-tertiary mt-1">Aún no hay comisiones en este período.</p>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const cobradas = payload.find(p => p.dataKey === 'Cobradas')?.value || 0;
      const pendientes = payload.find(p => p.dataKey === 'Pendientes')?.value || 0;
      const total = cobradas + pendientes;

      return (
        <div className="bg-[#25292B] p-4 border border-[#3A4043] rounded-xl shadow-2xl min-w-[200px]">
          <p className="font-bold text-text-primary mb-3 capitalize text-[13px] border-b border-border-default pb-2">{label}</p>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-sm bg-brand-green" />
                <span className="text-xs font-medium text-text-secondary">Cobradas</span>
              </div>
              <span className="text-[13px] font-bold text-white">{formatMoney(cobradas)}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#D99016' }} />
                <span className="text-xs font-medium text-text-secondary">Pendientes</span>
              </div>
              <span className="text-[13px] font-bold text-white">{formatMoney(pendientes)}</span>
            </div>
            {total > 0 && (
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-border-subtle mt-1">
                <span className="text-xs font-bold text-text-primary">Total</span>
                <span className="text-[13px] font-bold text-white">{formatMoney(total)}</span>
              </div>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  const renderLegend = () => (
    <div className="flex items-center justify-end gap-5 text-[11px] font-semibold text-text-secondary mb-2 md:mb-0">
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-sm bg-brand-green" />
        <span>Cobradas</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#D99016' }} />
        <span>Pendientes</span>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col w-full h-full">
      {/* ── Header Compartido ── */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-text-primary">Evolución mensual</h2>
          <p className="text-xs text-text-secondary mt-1">Comisiones cobradas vs pendientes en el tiempo.</p>
        </div>
        <div className="flex flex-col md:items-end gap-2 shrink-0">
          <div className="flex bg-surface-base border border-border-default rounded-lg p-0.5 self-start md:self-auto">
            {[6, 12, 'all'].map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 text-[11px] font-bold rounded-md transition-colors ${
                  period === p ? 'bg-surface-elevated text-white shadow-sm' : 'text-text-tertiary hover:text-text-secondary'
                }`}
              >
                {p === 'all' ? 'Histórico' : `${p} meses`}
              </button>
            ))}
          </div>
          <div className="hidden md:block">{renderLegend()}</div>
        </div>
      </div>
      <div className="md:hidden">{renderLegend()}</div>

      {/* ── Gráfico ── */}
      <div className="h-[280px] md:h-[320px] w-full mt-2 relative">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 20, right: 25, left: 10, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#25292B" />
            <XAxis 
              dataKey="name" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#929A9D', fontSize: 10, fontWeight: 600 }} 
              dy={15}
              minTickGap={15}
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#929A9D', fontSize: 10, fontWeight: 600 }}
              tickFormatter={(value) => `$${value >= 1000000 ? (value/1000000).toFixed(value % 1000000 === 0 ? 0 : 1).replace('.', ',') + 'M' : value >= 1000 ? (value/1000).toFixed(0) + 'k' : value}`}
              dx={-10}
              width={55}
              domain={[0, 'dataMax']}
              scale="linear"
            />
            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.02)' }} />
            <Bar 
              dataKey="Cobradas" 
              fill="#00E887" 
              radius={[6, 6, 0, 0]}
              maxBarSize={30}
            />
            <Line 
              type="monotone" 
              dataKey="Pendientes" 
              stroke="#D99016" 
              strokeWidth={3}
              dot={{ r: 4, strokeWidth: 0, fill: '#D99016' }}
              activeDot={{ r: 6, strokeWidth: 0, fill: '#D99016' }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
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
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto">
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
                label="MRR (Suscripciones en USD)"
                value={formatMoneyUSD(data.mrr)}
                note="Ingreso mensual recurrente"
                colorClass="text-brand-primary"
                bgClass="bg-brand-primary/10"
              />
              <StatCard
                icon={TrendingUp}
                label="Comisiones cobradas (En ARS)"
                value={formatMoney(data.commissions.collected)}
                note={`Volumen total: ${formatMoney(data.commissions.totalVolumePaid)}`}
                colorClass="text-semantic-success"
                bgClass="bg-semantic-success/10"
              />
              <StatCard
                icon={TrendingUp}
                label="Comisión Proyectada (En ARS)"
                value={formatMoney(data.commissions.projected)}
                note={`Ganancia máxima potencial`}
                colorClass="text-purple-600"
                bgClass="bg-purple-600/10"
              />
              <StatCard
                icon={PercentCircle}
                label="Comisiones pendientes (En ARS)"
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



            {/* Main Chart */}
            <div className="bg-surface-overlay border border-border-default rounded-xl p-6 mb-8">
              <CommissionsChart items={data.monthly} />
            </div>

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
                        <th className="px-4 py-3 text-right">Volumen vendido (ARS)</th>
                        <th className="px-4 py-3 text-right">Comisiones cobradas (ARS)</th>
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
