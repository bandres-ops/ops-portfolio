import { useEffect, useState } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import PageErrorBanner from '../components/PageErrorBanner';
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
        <div className="bg-surface-elevated/90 backdrop-blur-md p-4 border border-border-subtle rounded-xl shadow-2xl min-w-[200px]">
          <p className="font-bold text-text-primary mb-3 capitalize text-[13px] border-b border-border-subtle pb-2">{label}</p>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-sm bg-[#00E887]" />
                <span className="text-xs font-medium text-text-secondary">Cobradas</span>
              </div>
              <span className="text-[13px] font-bold text-white">{formatMoney(cobradas)}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-full bg-[#9B5CFF]" />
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
        <div className="w-2.5 h-2.5 rounded-sm bg-[#00E887]" />
        <span>Cobradas</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full bg-[#9B5CFF]" />
        <span>Pendientes</span>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col w-full h-full">
      {/* ── Header Compartido ── */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-lg font-bold text-text-primary">Evolución mensual</h2>
          <p className="text-sm text-text-secondary mt-1">Comisiones cobradas vs pendientes en el tiempo.</p>
        </div>
        <div className="flex flex-col md:items-end gap-2 shrink-0">
          <div className="flex bg-surface-elevated/50 border border-border-subtle rounded-lg p-0.5 self-start md:self-auto">
            {[6, 12, 'all'].map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 text-[11px] font-bold rounded-md transition-colors ${
                  period === p ? 'bg-surface-base text-text-primary shadow-sm border border-border-default' : 'text-text-tertiary hover:text-text-secondary border border-transparent'
                }`}
              >
                {p === 'all' ? 'Histórico' : `${p} meses`}
              </button>
            ))}
          </div>
          <div className="hidden md:block">{renderLegend()}</div>
        </div>
      </div>
      <div className="md:hidden mb-4">{renderLegend()}</div>

      {/* ── Gráfico ── */}
      <div className="h-[280px] md:h-[320px] w-full relative">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 20, right: 25, left: 10, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
            <XAxis 
              dataKey="name" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#929A9D', fontSize: 11, fontWeight: 500 }} 
              dy={15}
              minTickGap={15}
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: '#929A9D', fontSize: 11, fontWeight: 500 }}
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
              maxBarSize={40}
            />
            <Line 
              type="monotone" 
              dataKey="Pendientes" 
              stroke="#9B5CFF" 
              strokeWidth={3}
              dot={{ r: 4, strokeWidth: 0, fill: '#9B5CFF' }}
              activeDot={{ r: 6, strokeWidth: 0, fill: '#9B5CFF' }}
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
    <div className="flex h-screen bg-surface-base relative page-transition-enter overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">Dashboard del SaaS</h1>
            <p className="text-text-secondary mt-1 font-medium">
              Reporte global de ingresos, comisiones y suscripciones
            </p>
          </div>
        </div>

        <PageErrorBanner message={error} onRetry={loadData} />

        {loading ? (
          <div className="flex flex-col items-center justify-center h-64 text-text-tertiary">
            <Loader className="w-8 h-8 mb-4" />
            <p className="text-sm font-medium">Cargando métricas de plataforma...</p>
          </div>
        ) : data && (
          <>
            {/* KPI Strip 1 - Ingresos Monetarios */}
            <div className="flex flex-col lg:flex-row items-center justify-between bg-surface-overlay border border-border-default shadow-sm rounded-xl p-4 lg:p-6 mb-6 gap-6 lg:gap-0 lg:divide-x divide-border-subtle">
              <div className="flex-1 px-4 text-center lg:text-left w-full">
                <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center lg:justify-start gap-2">
                  <DollarSign size={14} className="text-brand-primary" />
                  MRR (USD)
                </p>
                <p className="text-2xl font-black text-text-primary">{formatMoneyUSD(data.mrr)}</p>
                <p className="text-[11px] font-semibold text-text-tertiary mt-1">Ingreso mensual recurrente</p>
              </div>
              <div className="flex-1 px-4 text-center lg:text-left w-full pt-4 lg:pt-0 border-t border-border-subtle lg:border-t-0">
                <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center lg:justify-start gap-2">
                  <TrendingUp size={14} className="text-[#00E887]" />
                  Comisiones Cobradas
                </p>
                <p className="text-2xl font-black text-text-primary">{formatMoney(data.commissions.collected)}</p>
                <p className="text-[11px] font-semibold text-text-tertiary mt-1">Volumen: {formatMoney(data.commissions.totalVolumePaid)}</p>
              </div>
              <div className="flex-1 px-4 text-center lg:text-left w-full pt-4 lg:pt-0 border-t border-border-subtle lg:border-t-0">
                <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center lg:justify-start gap-2">
                  <TrendingUp size={14} className="text-[#9B5CFF]" />
                  Comisión Proyectada
                </p>
                <p className="text-2xl font-black text-text-primary">{formatMoney(data.commissions.projected)}</p>
                <p className="text-[11px] font-semibold text-text-tertiary mt-1">Ganancia potencial</p>
              </div>
              <div className="flex-1 px-4 text-center lg:text-left w-full pt-4 lg:pt-0 border-t border-border-subtle lg:border-t-0">
                <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center lg:justify-start gap-2">
                  <PercentCircle size={14} className="text-semantic-warning" />
                  Comisiones Pendientes
                </p>
                <p className="text-2xl font-black text-text-primary">{formatMoney(data.commissions.pending)}</p>
                <p className="text-[11px] font-semibold text-text-tertiary mt-1">Volumen: {formatMoney(data.commissions.totalVolumePending)}</p>
              </div>
            </div>

            {/* KPI Strip 2 - Volúmenes */}
            <div className="flex flex-col lg:flex-row items-center justify-between bg-surface-overlay border border-border-default shadow-sm rounded-xl p-4 lg:p-6 mb-8 gap-6 lg:gap-0 lg:divide-x divide-border-subtle">
              <div className="flex-1 px-4 text-center lg:text-left w-full">
                <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center lg:justify-start gap-2">
                  <Building2 size={14} className="text-[#9B5CFF]" />
                  Organizaciones
                </p>
                <p className="text-2xl font-black text-text-primary">{data.counts.organizations}</p>
              </div>
              <div className="flex-1 px-4 text-center lg:text-left w-full pt-4 lg:pt-0 border-t border-border-subtle lg:border-t-0">
                <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center lg:justify-start gap-2">
                  <Calendar size={14} className="text-brand-primary" />
                  Eventos activos
                </p>
                <p className="text-2xl font-black text-text-primary">{data.counts.activeEvents}</p>
                <p className="text-[11px] font-semibold text-text-tertiary mt-1">{data.counts.totalEvents} históricos</p>
              </div>
              <div className="flex-1 px-4 text-center lg:text-left w-full pt-4 lg:pt-0 border-t border-border-subtle lg:border-t-0">
                <p className="text-[12px] font-bold text-text-tertiary uppercase tracking-wider mb-1 flex items-center justify-center lg:justify-start gap-2">
                  <Ticket size={14} className="text-cyan-500" />
                  Entradas vendidas
                </p>
                <p className="text-2xl font-black text-text-primary">{data.commissions.totalTicketsSold.toLocaleString('es-AR')}</p>
                <p className="text-[11px] font-semibold text-text-tertiary mt-1">{data.commissions.totalTicketsPending} en proceso</p>
              </div>
            </div>

            {/* Main Chart */}
            <div className="bg-surface-base border border-border-subtle rounded-xl p-6 mb-8">
              <CommissionsChart items={data.monthly} />
            </div>

            {/* Organization ranking */}
            <div className="bg-surface-base border border-border-subtle rounded-xl p-6 lg:p-8">
              <h2 className="text-lg font-bold text-text-primary mb-1">Ranking de Organizaciones</h2>
              <p className="text-sm text-text-secondary mb-6">Ingresos generados para la plataforma por cada organización.</p>

              {data.organizationRanking.length === 0 ? (
                <div className="flex items-center justify-center h-32 border-2 border-dashed border-border-subtle rounded-xl bg-surface-elevated/30 text-text-tertiary text-sm font-medium">
                  Sin organizaciones registradas
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface-elevated/50 text-[11px] font-bold uppercase tracking-wider text-text-tertiary">
                      <tr>
                        <th className="px-5 py-3 whitespace-nowrap rounded-l-lg">#</th>
                        <th className="px-5 py-3 whitespace-nowrap">Organización</th>
                        <th className="px-5 py-3 whitespace-nowrap">Plan</th>
                        <th className="px-5 py-3 whitespace-nowrap text-center">% Fee</th>
                        <th className="px-5 py-3 whitespace-nowrap text-center">Eventos</th>
                        <th className="px-5 py-3 whitespace-nowrap text-right">Volumen (ARS)</th>
                        <th className="px-5 py-3 whitespace-nowrap text-right rounded-r-lg">Comisiones (ARS)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {data.organizationRanking.map((org, i) => (
                        <tr key={org.orgId} className="hover:bg-surface-elevated transition-colors group">
                          <td className="px-5 py-4 font-bold text-text-tertiary">{i + 1}</td>
                          <td className="px-5 py-4 font-bold text-text-primary">{org.orgName}</td>
                          <td className="px-5 py-4">
                            <span className="px-2 py-0.5 bg-surface-elevated border border-border-default rounded-md text-[11px] font-bold text-text-secondary">{org.planName}</span>
                          </td>
                          <td className="px-5 py-4 text-center font-semibold text-text-secondary">{org.feePercent}%</td>
                          <td className="px-5 py-4 text-center font-semibold text-text-secondary">{org.eventCount}</td>
                          <td className="px-5 py-4 text-right font-bold text-text-secondary">{formatMoney(org.totalVolume)}</td>
                          <td className="px-5 py-4 text-right font-black text-[#00E887]">{formatMoney(org.platformRevenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
