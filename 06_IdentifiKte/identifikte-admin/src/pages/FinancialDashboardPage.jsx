import React, { useEffect, useMemo, useState, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useParams, useSearchParams } from "react-router-dom";
import { Sidebar } from "../components/layout/Sidebar";
import api from "../services/api";
import { downloadResponseFile } from "../services/download";
import { useToast } from "../context/ToastContext";
import PageErrorBanner from "../components/PageErrorBanner";
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  DollarSign,
  Download,
  PlusCircle,
  ReceiptText,
  RotateCcw,
  Search,
  Ticket,
  TrendingUp,
  UsersRound,
  Wallet,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { PageLoader } from "../components/ui/PageLoader";
import { EmptyState } from "../components/ui/EmptyState";
import { StatStrip } from "../components/ui/StatStrip";
import { GlobalEventsTable } from "../components/ui/GlobalEventsTable";
import { Button } from "../components/ui/Button";
import { financialMovementLabel } from "../utils/financialMovementLabels";
import { ReportSelect } from "../components/ui/ReportSelect";
import { FeatureGate } from "../components/entitlements/FeatureGate";
import { FEATURE_CODES } from "../services/featureEntitlementService";
import { AnalyticsContent } from "./AdvancedAnalyticsPage";
import OperationalAnalyticsContent from "../components/reports/OperationalAnalyticsContent";
import OrganizationAnalyticsSection from "../components/reports/OrganizationAnalyticsSection";
import PostEventReportSection from "../components/reports/PostEventReportSection";
import { useOrganizationFeatureEntitlement } from "../hooks/useOrganizationFeatureEntitlement";
import {
  ComposedChart,
  Bar,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
const numberFormatter = new Intl.NumberFormat("es-AR");

const formatMoney = (value, currency, fractionDigits = 0) => {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  const code = String(currency || "").toUpperCase();
  if (!code || code === 'UNKNOWN') return `${Number(value).toLocaleString('es-AR', { maximumFractionDigits: fractionDigits, minimumFractionDigits: fractionDigits })} · Moneda no registrada`;
  const locales = {
    ARS: "es-AR",
    MXN: "es-MX",
    COP: "es-CO",
    CLP: "es-CL",
    USD: "en-US",
    EUR: "es-ES",
  };
  return new Intl.NumberFormat(locales[currency] || "es-AR", {
    style: "currency",
    currency: code || "ARS",
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  }).format(Number(value || 0)) + ` ${code || "Moneda no registrada"}`;
};

const formatCurrencyBreakdown = (value, currency, buckets = [], field) => {
  const list = Array.isArray(buckets) ? buckets : [];
  if (list.length > 1) return list.map((bucket) => formatMoney(bucket[field], bucket.currency)).join("\n");
  return formatMoney(value, currency || list[0]?.currency);
};

const formatCount = (value) => numberFormatter.format(Number(value || 0));

const formatMonthLabel = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || "");
  return new Intl.DateTimeFormat("es-AR", { month: "short", year: "numeric" })
    .format(date)
    .replace(".", "");
};

function MetricBars({
  items,
  labelKey,
  valueKey,
  noteKey,
  noteFormatter,
  colorClass = "bg-brand-primary",
  emptyLabel = "Sin datos",
  currency = "ARS",
}) {
  const categoryCurrencies = new Set(items.flatMap((item) => (item.totalsByCurrency || []).map((bucket) => bucket.currency)));
  const hasMixedCurrencyItems = categoryCurrencies.size > 1 || items.some((item) => item.mixedCurrencies || (item.totalsByCurrency || []).length > 1);
  if (hasMixedCurrencyItems) {
    return <div className="space-y-3">{items.map((item) => <div key={String(item[labelKey])} className="rounded-lg border border-border-subtle bg-background/50 p-3"><p className="text-sm font-semibold text-text-primary">{item[labelKey]}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">{(item.totalsByCurrency || []).map((bucket) => <span key={bucket.currency} className="text-xs text-text-secondary">{bucket.currency}: {formatMoney(bucket[valueKey], bucket.currency)}{noteKey && bucket[noteKey] != null ? ` · Promedio ${formatMoney(bucket[noteKey], bucket.currency, 2)}` : ''}</span>)}</div></div>)}</div>;
  }
  const maxValue = Math.max(
    ...items.map((item) => Number(item[valueKey] || 0)),
    1
  );

  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 border border-dashed border-border rounded-xl bg-background text-text-secondary text-sm">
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
          <div
            key={String(item[labelKey])}
            className="grid grid-cols-1 md:grid-cols-[180px_1fr_auto] gap-2 md:gap-4 items-center"
          >
            <div className="flex flex-col min-w-0">
              <span
                className="text-sm font-semibold text-text-primary truncate"
                title={item[labelKey]}
              >
                {item[labelKey]}
              </span>
              {noteKey && (
                <span className="text-[11px] font-medium text-text-muted uppercase tracking-wider truncate mt-0.5">
                  {noteFormatter
                    ? noteFormatter(item[noteKey], item)
                    : item[noteKey]}
                </span>
              )}
            </div>
            <div className="h-1.5 bg-input-background rounded-full overflow-hidden w-full hidden md:block">
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${colorClass}`}
                style={{ width: `${width}%` }}
              />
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

function MonthlyBars({
  items,
  dailyItems = [],
  addonsTotal = 0,
  currency = "ARS",
  title = "Evolución del saldo neto",
  subtitle = "Cobros acumulados —incluidos los manuales con importe— menos reembolsos, a lo largo del tiempo.",
  chartRange: controlledChartRange,
  onChartRangeChange,
  hideControls = false,
}) {
  const [internalChartRange, setInternalChartRange] = useState("monthly-12");
  const chartRange = controlledChartRange || internalChartRange;
  const setChartRange = onChartRangeChange || setInternalChartRange;
  const [granularity, period] = chartRange.split("-");

  if (
    (!items || items.length === 0) &&
    (!dailyItems || dailyItems.length === 0)
  ) {
    return (
      <div className="flex flex-col items-center justify-center h-[300px] bg-background text-text-secondary text-sm rounded-xl">
        <TrendingUp size={32} className="mb-3 text-text-muted" />
        <p className="font-semibold text-text-primary">
          Todavía no hay datos suficientes
        </p>
        <p className="text-xs text-text-muted mt-1">
          Los ingresos aparecerán cuando existan movimientos.
        </p>
      </div>
    );
  }

  const isDaily = granularity === "daily" && dailyItems.length > 0;
  const sourceItems = isDaily ? dailyItems : items || [];
  const chartCurrencies = [...new Set(sourceItems.flatMap((item) => (item.totalsByCurrency || []).map((bucket) => bucket.currency)))].sort();
  if (chartCurrencies.length > 1) {
    return <div className="space-y-6">{chartCurrencies.map((chartCurrency) => {
      let running = 0;
      const currencyData = sourceItems.map((item) => {
        const bucket = (item.totalsByCurrency || []).find((value) => value.currency === chartCurrency);
        if (bucket && item === sourceItems[0]) running = Number(bucket.openingBalance || 0);
        running += Number(bucket?.netMovement ?? bucket?.income ?? 0);
        const dateValue = isDaily ? item.day : item.month;
        return { label: item.label || formatMonthLabel(dateValue), balance: running, movement: Number(bucket?.netMovement ?? bucket?.income ?? 0), refunds: Number(bucket?.refundedAmount || 0) };
      });
      const visible = period === "all" ? currencyData : currencyData.slice(-Number(period) * (isDaily ? 31 : 1));
      return <section key={chartCurrency}><h3 className="mb-2 text-sm font-semibold text-text-secondary">{chartCurrency}</h3><div className="h-56"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={visible}><CartesianGrid stroke="#3A4A44" strokeOpacity={0.32} /><XAxis dataKey="label" tick={{ fill: "#9BA7A1", fontSize: 10 }} /><YAxis tickFormatter={(value) => formatMoney(value, chartCurrency, 0).replace(/\s/g, "")} tick={{ fill: "#9BA7A1", fontSize: 10 }} /><Tooltip formatter={(value, name) => [formatMoney(value, chartCurrency), name]} /><Area dataKey="balance" name="Saldo acumulado" fill="#00E88722" stroke="#00E887" /><Bar dataKey="movement" name="Movimiento" fill="#6B8CFF" /><Line dataKey="refunds" name="Reembolsos" stroke="#FF5A5F" /></ComposedChart></ResponsiveContainer></div></section>;
    })}</div>;
  }
  const hasLedgerMovements = sourceItems.some(
    (item) => Number(item.ledgerEntryCount || 0) > 0
  );
  let runningBalance = Number(sourceItems[0]?.openingBalance || 0);
  let runningAddons = 0;
  const cumulativeItems = sourceItems.map((item) => {
    const movement = hasLedgerMovements
      ? Number(item.netMovement || 0)
      : Number(item.income || 0);
    runningBalance += movement;
    runningAddons += Number(item.addonsIncome || 0);
    return { ...item, runningBalance, runningAddons };
  });

  let filteredItems = cumulativeItems;
  if (period !== "all") {
    const periodCount = Number(period);
    filteredItems = cumulativeItems.slice(
      -(isDaily ? periodCount * 31 : periodCount)
    );
  }

  const data = filteredItems.map((item) => {
    const movement = hasLedgerMovements
      ? Number(item.netMovement || 0)
      : Number(item.income || 0);
    const dateValue = isDaily ? item.day : item.month;
    const d = new Date(dateValue);
    let name = item.label || formatMonthLabel(dateValue);
    if (!Number.isNaN(d.getTime())) {
      name = new Intl.DateTimeFormat(
        "es-AR",
        isDaily
          ? { day: "2-digit", month: "short" }
          : { month: "short", year: "2-digit" }
      )
        .format(d)
        .replace(".", "");
      name = name.charAt(0).toUpperCase() + name.slice(1);
    }
    return {
      name,
      "Saldo neto": Number(item.runningBalance || 0),
      Movimiento: movement,
      Reembolsado: Number(item.refundedAmount || 0),
      Adicionales: Number(item.runningAddons || 0),
    };
  });

  const allZero = data.every(
    (d) => d["Saldo neto"] === 0 && d.Movimiento === 0
  );
  const hasAddons =
    Number(addonsTotal || 0) > 0 || data.some((item) => item.Adicionales > 0);

  if (allZero && data.length > 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[300px] bg-background text-text-secondary text-sm rounded-xl">
        <TrendingUp size={32} className="mb-3 text-text-muted" />
        <p className="font-semibold text-text-primary">
          Sin ingresos registrados
        </p>
        <p className="text-xs text-text-muted mt-1">
          Aún no hay movimientos en este período.
        </p>
      </div>
    );
  }

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const saldoNeto =
        payload.find((p) => p.dataKey === "Saldo neto")?.value || 0;
      const adicionales =
        payload.find((p) => p.dataKey === "Adicionales")?.value || 0;
      const movement = payload[0]?.payload?.Movimiento || 0;
      const reembolsado = payload[0]?.payload?.Reembolsado || 0;

      return (
        <div className="bg-input-background p-4 border border-[#3A4043] rounded-xl shadow-2xl min-w-[200px]">
          <p className="font-bold text-text-primary mb-3 capitalize text-[13px] border-b border-border pb-2">
            {label}
          </p>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <div
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: "#C4F6DE" }}
                />
                <span className="text-xs font-medium text-text-secondary">
                  Saldo acumulado
                </span>
              </div>
              <span className="text-[13px] font-bold text-white">
                {formatMoney(saldoNeto, currency)}
              </span>
            </div>
            {adicionales > 0 && (
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-border-subtle mt-1">
                <div className="flex items-center gap-2">
                  <div className="h-px w-3 bg-[#5EA6FF]" />
                  <span className="text-xs font-medium text-text-secondary">
                    Adicionales acumulados
                  </span>
                </div>
                <span className="text-[13px] font-bold text-[#8DBDFF]">
                  {formatMoney(adicionales, currency)}
                </span>
              </div>
            )}
            {movement !== 0 && (
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-border-subtle mt-1">
                <span
                  className={`text-xs font-bold ${
                    movement > 0 ? "text-brand-primary" : "text-red-400"
                  }`}
                >
                  {movement > 0 ? "Subió en el período" : "Bajó en el período"}
                </span>
                <span
                  className={`text-[13px] font-bold ${
                    movement > 0 ? "text-brand-primary" : "text-red-400"
                  }`}
                >
                  {movement > 0 ? "+" : "−"}
                  {formatMoney(Math.abs(movement), currency)}
                </span>
              </div>
            )}
            {reembolsado > 0 && (
              <p className="text-[11px] font-medium text-red-400">
                Incluye {formatMoney(reembolsado, currency)} reembolsados
              </p>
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
        <div
          className="w-2.5 h-2.5 rounded-full"
          style={{ backgroundColor: "#00E887" }}
        />
        <span>Sube</span>
      </div>
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full bg-[#FF5A5F]" />
        <span>Baja / reembolso</span>
      </div>
      <div className="flex items-center gap-2">
        <div
          className="w-2.5 h-2.5 rounded-full"
          style={{ backgroundColor: "#C4F6DE" }}
        />
        <span>Saldo acumulado</span>
      </div>
      {hasAddons && (
        <div className="flex items-center gap-2">
          <div className="h-px w-3 bg-[#5EA6FF]" />
          <span>Adicionales</span>
        </div>
      )}
    </div>
  );

  const renderBalanceSegments = ({ points = [] }) => (
    <g aria-label="Evolución del saldo neto">
      {points.slice(1).map((point, index) => {
        const previous = points[index];
        if (
          [previous?.x, previous?.y, point?.x, point?.y].some(
            (value) => value === null || value === undefined
          )
        )
          return null;

        const change = Number(point.payload?.Movimiento || 0);
        const color = change < 0 ? "#FF5A5F" : "#00E887";
        const controlDistance = Math.min(
          Math.abs(point.x - previous.x) * 0.42,
          120
        );
        const path = `M ${previous.x},${previous.y} C ${
          previous.x + controlDistance
        },${previous.y} ${point.x - controlDistance},${point.y} ${point.x},${
          point.y
        }`;

        return (
          <g key={`${previous.x}-${point.x}`}>
            <path
              d={path}
              fill="none"
              stroke={color}
              strokeOpacity={0.12}
              strokeWidth={4}
              strokeLinecap="round"
            />
            <path
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </g>
  );

  return (
    <div className="flex flex-col w-full h-full">
      {/* ── Header Compartido ── */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 mb-4">
        <div>
          <h2 className="text-base font-semibold text-text-primary">{title}</h2>
          <p className="text-xs text-text-secondary mt-1">{subtitle}</p>
        </div>
        <div className="flex flex-col md:items-end gap-3 shrink-0">
          {!hideControls && (
            <label className="relative block">
              <span className="sr-only">Vista y período del gráfico</span>
              <select
                value={chartRange}
                onChange={(event) => setChartRange(event.target.value)}
                className="report-select min-h-11 appearance-none rounded-lg border border-border bg-background py-2 pl-3 pr-10 text-sm font-medium text-text-primary outline-none transition-colors hover:border-border-strong focus:border-brand-primary"
              >
                <option value="monthly-6">Mensual · últimos 6 meses</option>
                <option value="monthly-12">Mensual · últimos 12 meses</option>
                <option value="monthly-all">Mensual · histórico</option>
                {dailyItems.length > 0 && (
                  <>
                    <option value="daily-1">Diario · últimos 30 días</option>
                    <option value="daily-3">Diario · últimos 90 días</option>
                    <option value="daily-all">Diario · histórico</option>
                  </>
                )}
              </select>
              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary"
                aria-hidden="true"
              />
            </label>
          )}
          <div className="hidden md:block">{renderLegend()}</div>
        </div>
      </div>
      <div className="md:hidden">{renderLegend()}</div>

      {/* ── Gráfico ── */}
      <div className="relative mt-3 h-[300px] w-full overflow-hidden rounded-xl border border-border-subtle bg-[#101715] px-2 pt-1 md:h-[340px] md:px-3">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 24, right: 25, left: 28, bottom: 20 }}
          >
            <defs>
              <linearGradient id="balance-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00E887" stopOpacity={0.26} />
                <stop offset="78%" stopColor="#00E887" stopOpacity={0.045} />
                <stop offset="100%" stopColor="#00E887" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke="#3A4A44"
              strokeOpacity={0.32}
              horizontal
              vertical
            />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#9BA7A1", fontSize: 10, fontWeight: 600 }}
              dy={15}
              minTickGap={isDaily ? 38 : 15}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: "#9BA7A1", fontSize: 10, fontWeight: 600 }}
              tickFormatter={(value) =>
                formatMoney(value, currency, 0).replace(/\s/g, "")
              }
              dx={0}
              width={76}
              domain={[0, "auto"]}
              padding={{ top: 14, bottom: 14 }}
              scale="linear"
            />
            <Tooltip content={<CustomTooltip />} cursor={false} />
            <Area
              dataKey="Saldo neto"
              type="monotone"
              stroke="none"
              fill="url(#balance-area)"
              isAnimationActive={false}
              activeDot={false}
            />
            <Line
              dataKey="Saldo neto"
              stroke="transparent"
              strokeWidth={0}
              type="linear"
              activeDot={false}
              dot={false}
              name="Saldo neto"
              shape={renderBalanceSegments}
            />
            {hasAddons && (
              <Line
                dataKey="Adicionales"
                type="monotone"
                stroke="#5EA6FF"
                strokeWidth={1.5}
                strokeDasharray="5 4"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
                name="Adicionales"
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const reportTabs = [
  { id: "summary", label: "Resumen" },
  { id: "sales", label: "Finanzas" },
  { id: "checkin", label: "Asistencia" },
  { id: "operations", label: "Operación" },
  { id: "post-event", label: "Informe final" },
];
const organizationReportTabs = reportTabs.filter(
  (tab) => tab.id !== "operations"
);

function ReportTabs({ tabs = reportTabs, activeTab, onChange }) {
  return (
    <nav
      className="mb-8 flex gap-5 overflow-x-auto border-b border-border-subtle"
      aria-label="Secciones de reportes"
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`shrink-0 border-b-2 px-1 pb-3 pt-1 text-sm font-semibold transition-colors ${
            activeTab === tab.id
              ? "border-brand-primary text-text-primary"
              : "border-transparent text-text-muted hover:text-text-primary"
          }`}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

function OrganizationSalesTrend({ items, currency = "ARS" }) {
  if (!items?.length)
    return (
      <div className="flex min-h-48 items-center justify-center text-sm text-text-muted">
        Todavía no hay movimientos registrados.
      </div>
    );
  const currencies = [...new Set(items.flatMap((item) => (item.totalsByCurrency || []).map((bucket) => bucket.currency)))].sort();
    const series = currencies.length ? currencies : currency ? [currency] : [];
  return <div className="space-y-5">{series.map((seriesCurrency) => {
    const data = items.map((item) => ({
      name: item.label || formatMonthLabel(item.month),
      ventas: Number(item.ticketsSold || 0),
      ingresos: Number((item.totalsByCurrency || []).find((bucket) => bucket.currency === seriesCurrency)?.income ?? (currencies.length ? 0 : item.income) ?? 0),
    }));
    return <section key={seriesCurrency} className="h-64 w-full"><h3 className="mb-1 text-xs font-semibold text-text-secondary">Ingresos · {seriesCurrency}</h3>
    <ResponsiveContainer width="100%" height="90%">
        <ComposedChart
          data={data}
          margin={{ top: 12, right: 18, left: 0, bottom: 8 }}
        >
          <CartesianGrid
            vertical={false}
            stroke="#25292B"
            strokeOpacity={0.5}
          />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#929A9D", fontSize: 10 }}
            dy={8}
          />
          <YAxis
            yAxisId="sales"
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#929A9D", fontSize: 10 }}
            width={36}
          />
          <YAxis
            yAxisId="income"
            orientation="right"
            axisLine={false}
            tickLine={false}
            tick={{ fill: "#929A9D", fontSize: 10 }}
            width={56}
            tickFormatter={(value) =>
              formatMoney(value, seriesCurrency, 0).replace(/\s/g, "")
            }
          />
          <Tooltip
            contentStyle={{
              background: "#171B1D",
              border: "1px solid #303638",
              borderRadius: 8,
              color: "#F4F6F5",
            }}
            labelClassName="text-text-primary"
            formatter={(value, name) => [
              name === "Ingresos"
                ? formatMoney(value, seriesCurrency)
                : formatCount(value),
              name === "Ventas" ? "Entradas" : name,
            ]}
          />
          <Legend
            wrapperStyle={{ color: "#A7AFAC", fontSize: 11, paddingTop: 8 }}
            formatter={(value) => (value === "Ventas" ? "Entradas" : value)}
          />
          <Bar
            yAxisId="sales"
            dataKey="ventas"
            name="Ventas"
            fill="#6B8CFF"
            radius={[4, 4, 0, 0]}
            maxBarSize={22}
          />
          <Line
            yAxisId="income"
            type="monotone"
            dataKey="ingresos"
            name="Ingresos"
            stroke="#00E887"
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 4 }}
          />
        </ComposedChart>
    </ResponsiveContainer></section>;
  })}</div>;
}

function BasicEventReportSection({ tab, report, stats }) {
  if (tab === "sales") {
    return (
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border border-border bg-surface p-6">
            <MonthlyBars
              items={report.monthly || []}
              dailyItems={report.daily || []}
              currency={report.summary?.currency}
              title="Evolución de ventas"
              subtitle="Ingresos cobrados y pendientes del evento."
            />
          </section>
          <section className="rounded-xl border border-border bg-surface p-6">
            <h2 className="mb-4 text-base font-semibold text-text-primary">
              Origen de entradas
            </h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Transferencias</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.bankTransferTicketsSold)}
                </p>
              </div>
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Manual</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.manualTicketsSold)}
                </p>
              </div>
              <div className="rounded-lg bg-background p-4">
                <p className="text-xs text-text-muted">Cortesías</p>
                <p className="mt-1 text-xl font-bold text-text-primary">
                  {formatCount(report.summary?.complimentaryTickets)}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-6">
      <StatStrip
        items={[
          {
            label: "Entradas emitidas",
            value: stats?.paid ?? 0,
            meta: "Ventas, manuales y cortesías válidas",
            icon: Ticket,
            color: "default",
          },
          {
            label: "Con check-in",
            value: stats?.checked_in ?? 0,
            meta: "Check-in confirmado",
            icon: ReceiptText,
            color: "info",
          },
          {
            label: "Pendientes de ingreso",
            value: stats?.pending_checkin ?? 0,
            meta: "Emitidas que aún no ingresaron",
            icon: Wallet,
            color: "warning",
          },
        ]}
      />
      <section className="rounded-xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold text-text-primary">
          Estado de asistencia
        </h2>
        <p className="mt-1 text-sm text-text-secondary">
          La información básica de ingreso permanece disponible para todos los
          planes.
        </p>
      </section>
    </section>
  );
}

function CollectionRateRing({ rate }) {
  const safeRate = Math.max(0, Math.min(Number(rate || 0), 100));
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const completed = (safeRate / 100) * circumference;
  return (
    <svg
      viewBox="0 0 48 48"
      className="h-14 w-14 shrink-0 -rotate-90"
      aria-hidden="true"
    >
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        className="text-input-background"
      />
      <circle
        cx="24"
        cy="24"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={
          String(completed) + " " + String(circumference - completed)
        }
        className="text-brand-primary"
      />
    </svg>
  );
}

function OnlinePaymentReconciliation({ eventId }) {
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');
  useEffect(() => {
    let current = true;
    api.get('/api/organization/billing/financial-summary', { params: eventId ? { eventId } : {} })
      .then((response) => { if (current) { setData(response.data?.data || null); setState('ready'); } })
      .catch(() => { if (current) setState('error'); });
    return () => { current = false; };
  }, [eventId]);
  const currencies = data?.currencies || [];
  return <section className="border-y border-border-subtle py-4" aria-labelledby="online-finance-reconciliation-title">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="online-finance-reconciliation-title" className="text-sm font-bold text-text-primary">Conciliación de pagos online</h2><span className="text-xs text-text-muted">Fuente: registros conciliados con Mercado Pago</span></div>
    <p className="mt-1 max-w-3xl text-xs leading-5 text-text-muted">Este desglose corresponde solo a Checkout Pro. Transferencias, cobros manuales, cortesías y suscripciones se mantienen en sus secciones y no se suman aquí. No representa el saldo disponible en la cuenta del vendedor.</p>
    {state === 'loading' ? <p role="status" className="mt-3 text-sm text-text-muted">Cargando conciliación online…</p>
      : state === 'error' ? <p role="alert" className="mt-3 text-sm text-text-secondary">No se pudo cargar la conciliación de Mercado Pago. Los totales generales del informe conservan su fuente original.</p>
        : currencies.length === 0 ? <p className="mt-3 text-sm text-text-muted">No hay pagos online registrados para este alcance.</p>
          : <div className="mt-3 divide-y divide-border-subtle border-y border-border-subtle">{currencies.map((item) => <div key={item.currency} className="py-3 first:pt-2 last:pb-2"><p className="mb-2 text-xs font-semibold text-text-secondary">Importes en {item.currency}</p><dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">{[ ["Ventas brutas online aprobadas", formatMoney(item.grossConfirmed, item.currency)], ["Comisión solicitada a IdentifiKte", formatMoney(item.platformFeeRequested, item.currency)], ["Comisión confirmada por MP", formatMoney(item.platformFeeConfirmed, item.currency)], ["Cargo de procesamiento informado", formatMoney(item.processorFeeConfirmed, item.currency)], ["Neto confirmado por MP", formatMoney(item.netReceivedConfirmed, item.currency)], ["Neto estimado", formatMoney(item.estimatedOrganizationNet, item.currency)], ["Pagos pendientes", formatCount(item.pendingCount)], ["Reembolsos confirmados", formatMoney(data.refundsByCurrency?.find((refund) => refund.currency === item.currency)?.confirmedAmount, item.currency)] ].map(([label, value]) => <div key={label}><dt className="text-xs text-text-muted">{label}</dt><dd className="mt-1 text-sm font-semibold text-text-primary">{value}</dd></div>)}</dl><p className="mt-2 text-[11px] text-text-muted">{item.netReceivedConfirmedCount || 0} pagos con neto confirmado · {item.approvedCount - (item.netReceivedConfirmedCount || 0)} sin conciliación completa. Mercado Pago administra la disponibilidad; la fecha informada no confirma que el dinero ya esté disponible.</p></div>)}</div>}
  </section>;
}

function OrganizationFinanceReport({ report, eventView = false, eventId }) {
  const [chartRange, setChartRange] = useState("monthly-12");
  const [selectedEventId, setSelectedEventId] = useState("");
  const summary = report?.summary || {};
  const currency = summary.currency || summary.defaultCurrency;
  const paidEntries = Number(summary.ticketsPaid ?? summary.ticketsSold ?? 0);
  const pendingEntries = Number(summary.ticketsPending || 0);
  const refundedEntries = Number(summary.ticketsRefunded || 0);
  const collectionBase = paidEntries + pendingEntries + refundedEntries;
  const collectionRate =
    collectionBase > 0
      ? Number(((paidEntries / collectionBase) * 100).toFixed(1))
      : 0;
  const totalSources = [
    "providerTicketsSold",
    "bankTransferTicketsSold",
    "manualTicketsSold",
    "complimentaryTickets",
  ].reduce((total, key) => total + Number(summary[key] || 0), 0);
  const sources = [
    ["Transferencia", summary.bankTransferTicketsSold],
    ["Cortesías", summary.complimentaryTickets],
    ["Mercado Pago", summary.providerTicketsSold],
    ["Manual", summary.manualTicketsSold],
  ];
  const projected = summary.projectedRevenue == null ? null : Number(summary.projectedRevenue);
  const actual = summary.totalIncome == null ? null : Number(summary.totalIncome);
  const projectionRate = projected > 0 && actual != null ? Math.round((actual / projected) * 100) : 0;
  const onlineSummaryEventId = eventView ? eventId || report?.events?.[0]?.eventId : selectedEventId;
  const sourceLabel = {
    bank_transfer: "Transferencia",
    transfer: "Transferencia",
    transferencia: "Transferencia",
    provider: "Mercado Pago",
    mercado_pago: "Mercado Pago",
    mercadopago: "Mercado Pago",
    manual: "Manual",
    complimentary: "Cortesía",
    courtesy: "Cortesía",
    unknown: "Sin determinar",
  };
  const financeCards = [
    {
      label: "Recaudación neta",
      value: formatCurrencyBreakdown(actual, currency, summary.totalsByCurrency, "totalIncome"),
      icon: DollarSign,
    },
    {
      label: "Cobros pendientes",
      value: formatCurrencyBreakdown(summary.pendingCollection, currency, summary.totalsByCurrency, "pendingCollection"),
      icon: Wallet,
    },
    {
      label: "Adicionales cobrados",
      value: formatCurrencyBreakdown(report?.addons?.income, currency, report?.addons?.incomeTotalsByCurrency, "amount"),
      icon: PlusCircle,
    },
    {
      label: "Ticket promedio",
      value: formatCurrencyBreakdown(summary.averagePerRegistration, currency, summary.totalsByCurrency, "averagePerRegistration"),
      icon: ReceiptText,
    },
  ];
  const isDaily = chartRange.startsWith("daily");
  const changeGranularity = (nextDaily) => {
    if (nextDaily === isDaily) return;
    const period = chartRange.split("-")[1] || "12";
    if (nextDaily) setChartRange(period === "all" ? "daily-all" : "daily-3");
    else setChartRange(period === "all" ? "monthly-all" : "monthly-12");
  };

  return (
    <div className="space-y-5">
      <OnlinePaymentReconciliation eventId={onlineSummaryEventId} />
      <section className="grid gap-2 md:grid-cols-[minmax(16rem,26rem)_minmax(17rem,27rem)_1fr] md:gap-2">
        <ReportSelect
          label="Período financiero"
          icon={CalendarDays}
          value={chartRange}
          onChange={setChartRange}
          options={[
            { value: "monthly-6", label: "Últimos 6 meses" },
            { value: "monthly-12", label: "Últimos 12 meses" },
            { value: "monthly-all", label: "Histórico completo" },
            { value: "daily-1", label: "Últimos 30 días" },
            { value: "daily-3", label: "Últimos 90 días" },
            { value: "daily-all", label: "Diario histórico" },
          ]}
        />
        {eventView ? (
          <div className="flex min-h-11 items-center gap-3 rounded-xl border border-border bg-surface px-3 text-sm font-medium text-text-primary">
            <Ticket
              size={18}
              className="shrink-0 text-text-secondary"
              aria-hidden="true"
            />
            <span className="truncate">
              {report?.events?.[0]?.eventName || "Evento actual"}
            </span>
          </div>
        ) : (
          <ReportSelect
            label="Filtrar por evento"
            icon={Ticket}
            value={selectedEventId}
            onChange={setSelectedEventId}
            options={[
              { value: "", label: "Todos los eventos" },
              ...(report?.events || []).map((event) => ({
                value: event.eventId,
                label: event.eventName,
              })),
            ]}
          />
        )}
        <div className="flex w-full rounded-xl border border-border bg-surface p-1 md:w-44 md:justify-self-end">
          <button
            type="button"
            onClick={() => changeGranularity(false)}
            aria-pressed={!isDaily}
            className={
              "min-h-9 flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-colors " +
              (!isDaily
                ? "bg-brand-primary/10 text-brand-primary"
                : "text-text-secondary hover:text-text-primary")
            }
          >
            Mensual
          </button>
          <button
            type="button"
            onClick={() => changeGranularity(true)}
            aria-pressed={isDaily}
            className={
              "min-h-9 flex-1 rounded-lg px-4 py-2 text-xs font-semibold transition-colors " +
              (isDaily
                ? "bg-brand-primary/10 text-brand-primary"
                : "text-text-secondary hover:text-text-primary")
            }
          >
            Diario
          </button>
        </div>
      </section>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {financeCards.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary">
              <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm text-text-secondary">{label}</p>
              <p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">
                {value}
              </p>
            </div>
          </div>
        ))}
      </section>
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,0.8fr)]">
        <div className="rounded-xl border border-border bg-surface p-5 md:p-6">
          <MonthlyBars
            items={report?.monthly || []}
            dailyItems={report?.daily || []}
            addonsTotal={report?.addons?.income || 0}
            currency={currency}
            chartRange={chartRange}
            onChartRangeChange={setChartRange}
            hideControls
            title="Ingresos y adicionales"
            subtitle={
              eventView
                ? "Recaudación acumulada y adicionales cobrados en este evento."
                : "Recaudación acumulada y adicionales cobrados en el período."
            }
          />
        </div>
        <aside className="rounded-xl border border-border bg-surface p-5 md:p-6">
          <h2 className="text-lg font-semibold text-text-primary">
            Composición de cobros
          </h2>
          <div className="mt-6 space-y-5">
            {sources.map(([label, value]) => {
              const count = Number(value || 0);
              const percentage = totalSources
                ? Math.round((count / totalSources) * 100)
                : 0;
              return (
                <div key={label}>
                  <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                    <span className="text-text-secondary">{label}</span>
                    <span className="font-semibold text-text-primary">
                      {percentage}%
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-input-background">
                    <div
                      className="h-full rounded-full bg-brand-primary"
                      style={{ width: String(percentage) + "%" }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-7 flex items-center gap-4 rounded-xl border border-border-subtle bg-background/60 p-4">
            <CollectionRateRing rate={collectionRate} />
            <div>
              <p className="text-xl font-bold text-brand-primary">
                {collectionBase > 0
                  ? collectionRate.toLocaleString("es-AR", {
                      maximumFractionDigits: 1,
                    }) + "% de cobranza"
                  : "Sin cobranza registrada"}
              </p>
              <p className="mt-1 text-sm text-text-secondary">
                {eventView
                  ? "Del total generado en este evento."
                  : "Del total generado en tus eventos."}
              </p>
            </div>
          </div>
        </aside>
      </section>
      <section className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-5 md:p-6">
          <h2 className="text-lg font-semibold text-text-primary">
            Pendientes y movimientos recientes
          </h2>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[460px] text-left text-sm">
              <thead className="border-b border-border-subtle text-text-secondary">
                <tr>
                  <th className="pb-3 font-medium">Fecha</th>
                  <th className="pb-3 font-medium">Estado</th>
                  <th className="pb-3 text-right font-medium">Monto</th>
                  <th className="pb-3 text-right font-medium">Fuente</th>
                </tr>
              </thead>
              <tbody>
                {(report?.recentMovements || []).map((movement, index) => (
                  <tr
                    key={String(movement.occurredAt) + "-" + String(index)}
                    className="border-b border-border-subtle"
                  >
                    <td className="py-3 text-text-secondary">
                      {movement.occurredAt
                        ? new Intl.DateTimeFormat("es-AR", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                            .format(new Date(movement.occurredAt))
                            .replace(".", "")
                        : "—"}
                    </td>
                    <td
                      className={
                        "py-3 " +
                        (movement.amount < 0
                          ? "text-danger"
                          : "text-brand-primary")
                      }
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-current" />
                        {financialMovementLabel(movement.type)}
                      </span>
                    </td>
                    <td className="py-3 text-right font-semibold text-text-primary">
                      {formatMoney(Math.abs(movement.amount), movement.currency || currency)}
                    </td>
                    <td className="py-3 text-right text-text-secondary">
                      {sourceLabel[movement.source] ||
                        sourceLabel[movement.provider] ||
                        movement.source ||
                        movement.provider ||
                        "—"}
                    </td>
                  </tr>
                ))}
                {!(report?.recentMovements || []).length && (
                  <tr>
                    <td
                      colSpan="4"
                      className="py-8 text-center text-text-secondary"
                    >
                      Todavía no hay movimientos financieros registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <aside className="rounded-xl border border-border bg-surface p-5 md:p-6">
          <h2 className="text-lg font-semibold text-text-primary">
            Proyección
          </h2>
          <div className="mt-6 grid grid-cols-2 divide-x divide-border-subtle">
            <div>
              <p className="text-sm text-text-secondary">Recaudado</p>
              <p className="mt-2 text-3xl font-bold text-text-primary">
                {formatCurrencyBreakdown(actual, currency, summary.totalsByCurrency, "totalIncome")}
              </p>
            </div>
            <div className="pl-5">
              <p className="text-sm text-text-secondary">Proyectado</p>
              <p className="mt-2 text-3xl font-bold text-text-primary">
                {formatCurrencyBreakdown(projected, currency, summary.projectedTotalsByCurrency, "amount")}
              </p>
            </div>
          </div>
          <div className="mt-7 h-4 overflow-hidden rounded-full bg-input-background">
            <div
              className="h-full rounded-full bg-brand-primary"
              style={{ width: String(Math.min(projectionRate, 100)) + "%" }}
            />
          </div>
          <p className="mt-3 text-sm text-text-secondary">
              {projected > 0 && !summary.mixedCurrencies && !summary.projectedMixedCurrencies
                ? String(projectionRate) +
                "% de la proyección alcanzada para este período."
              : summary.mixedCurrencies || summary.projectedMixedCurrencies
                ? "La proyección y los cobros se muestran por moneda."
                : "Configurá una capacidad y un precio para ver la proyección."}
          </p>
        </aside>
      </section>
    </div>
  );
}

function BasicOrganizationReportSection({ tab, report }) {
  if (tab === "sales") return <OrganizationFinanceReport report={report} />;
  if (tab === "sales") {
    const sources = [
      ["Mercado Pago", report.summary?.providerTicketsSold],
      ["Transferencia", report.summary?.bankTransferTicketsSold],
      ["Manual", report.summary?.manualTicketsSold],
      ["Cortesías", report.summary?.complimentaryTickets],
    ];
    const totalSources = sources.reduce(
      (total, [, value]) => total + Number(value || 0),
      0
    );
    const paidEntries = Number(
      report.summary?.ticketsPaid ?? report.summary?.ticketsSold ?? 0
    );
    const pendingEntries = Number(report.summary?.ticketsPending || 0);
    const collectionRate =
      paidEntries + pendingEntries > 0
        ? Math.round((paidEntries / (paidEntries + pendingEntries)) * 1000) / 10
        : 0;
    const financeCards = [
      {
        label: "Recaudación neta",
        value: formatCurrencyBreakdown(report.summary?.totalIncome, report.summary?.currency, report.summary?.totalsByCurrency, "totalIncome"),
        icon: DollarSign,
      },
      {
        label: "Cobros pendientes",
        value: formatCurrencyBreakdown(report.summary?.pendingCollection, report.summary?.currency, report.summary?.totalsByCurrency, "pendingCollection"),
        icon: Wallet,
      },
      {
        label: "Adicionales cobrados",
        value: formatCurrencyBreakdown(report.addons?.income, report.summary?.currency, report.addons?.incomeTotalsByCurrency, "amount"),
        icon: PlusCircle,
      },
      {
        label: "Cobranza",
        value: `${collectionRate.toLocaleString("es-AR")}%`,
        icon: TrendingUp,
      },
    ];
    return (
      <div className="space-y-5">
        <section
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Indicadores financieros"
        >
          {financeCards.map(({ label, value, icon: Icon }) => (
            <div
              key={label}
              className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"
            >
              <span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary">
                <Icon size={24} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm text-text-secondary">{label}</p>
                <p className="mt-1 text-2xl font-bold tracking-[-0.03em] text-text-primary">
                  {value}
                </p>
              </div>
            </div>
          ))}
        </section>
        <section className="rounded-xl border border-border bg-surface p-5 md:p-7">
          <MonthlyBars
            items={report.monthly || []}
            dailyItems={report.daily || []}
            currency={report.summary?.currency}
            title="Ingresos y adicionales"
            subtitle="Recaudación confirmada, cobros pendientes y adicionales por período."
          />
        </section>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.8fr)]">
          <section className="rounded-xl border border-border bg-surface p-5 md:p-7">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-text-primary">
                Tendencia de ventas e ingresos
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                Compará volumen de entradas e ingresos a lo largo del tiempo.
              </p>
            </div>
            <OrganizationSalesTrend
              items={report.monthly || []}
              currency={report.summary?.currency}
            />
          </section>
          <section className="rounded-xl border border-border bg-surface p-5 md:p-7">
            <div className="mb-5">
              <h2 className="text-base font-semibold text-text-primary">
                Composición de cobros
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                Distribución de entradas según su origen.
              </p>
            </div>
            <div className="space-y-4">
              {sources.map(([label, value]) => {
                const count = Number(value || 0);
                const percentage =
                  totalSources > 0
                    ? Math.round((count / totalSources) * 100)
                    : 0;
                return (
                  <div key={label} className={count ? "" : "opacity-45"}>
                    <div className="mb-1.5 flex items-center justify-between gap-3">
                      <span className="truncate text-sm text-text-secondary">
                        {label}
                      </span>
                      <span className="whitespace-nowrap text-xs font-semibold text-text-primary">
                        {formatCount(count)} · {percentage}%
                      </span>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-background"
                      role="progressbar"
                      aria-label={`${label}: ${percentage}%`}
                      aria-valuenow={percentage}
                      aria-valuemin="0"
                      aria-valuemax="100"
                    >
                      <div
                        className="h-full rounded-full bg-brand-primary transition-all"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-border bg-surface p-6">
      <h2 className="mb-1 text-base font-semibold text-text-primary">
        Asistencia básica
      </h2>
      <p className="mb-5 text-xs text-text-secondary">
        Datos agregados disponibles para todos los planes.
      </p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Inscripciones con check-in</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">
            {formatCount(report.summary?.checkIns)}
          </p>
        </div>
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Entradas emitidas</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">
            {formatCount(report.summary?.ticketsPaid)}
          </p>
        </div>
        <div className="rounded-lg bg-background p-4">
          <p className="text-xs text-text-muted">Tasa de asistencia</p>
          <p className="mt-1 text-2xl font-bold text-text-primary">
            {report.summary?.attendanceRate == null
              ? "—"
              : `${Math.round(report.summary.attendanceRate * 100)}%`}
          </p>
        </div>
      </div>
    </section>
  );
}

function OrganizationPostEventReportSection({ report }) {
  const { status, allowed, retry } = useOrganizationFeatureEntitlement(
    FEATURE_CODES.ADVANCED_ANALYTICS
  );
  const eligibleEvents = useMemo(
    () =>
      (report?.events || []).filter((event) =>
        ["finished", "completed"].includes(
          String(event.eventStatus || event.status || "").toLowerCase()
        )
      ),
    [report]
  );
  const [selectedEventId, setSelectedEventId] = useState("");

  useEffect(() => {
    if (!eligibleEvents.some((event) => event.eventId === selectedEventId))
      setSelectedEventId(eligibleEvents[0]?.eventId || "");
  }, [eligibleEvents, selectedEventId]);

  if (status === "loading")
    return (
      <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-surface">
        <PageLoader text="Verificando acceso..." />
      </div>
    );
  if (status === "error")
    return (
      <PageErrorBanner
        message="No pudimos verificar el acceso al informe final."
        onRetry={retry}
      />
    );
  if (!allowed)
    return (
      <section className="rounded-2xl border border-border bg-surface p-8 text-center">
        <h2 className="text-xl font-bold text-text-primary">Informe final</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-text-secondary">
          El informe final está disponible en Pro con Analíticas avanzadas.
        </p>
        <Button
          className="mt-5"
          onClick={() => {
            window.location.href = "/settings/billing";
          }}
        >
          Conocer Pro
        </Button>
      </section>
    );
  if (!eligibleEvents.length)
    return (
      <EmptyState
        title={
          report?.events?.length
            ? "Todavía no hay informes finales disponibles"
            : "Aún no hay eventos disponibles"
        }
        message={
          report?.events?.length
            ? "Cuando finalice un evento, vas a poder consultar su informe final desde acá."
            : "Aún no hay eventos disponibles para generar un informe final."
        }
      />
    );

  return (
    <div className="space-y-5">
      {eligibleEvents.length > 1 && (
        <label className="block max-w-xl text-xs font-bold uppercase tracking-wide text-text-muted">
          Evento del informe
          <select
            value={selectedEventId}
            onChange={(event) => setSelectedEventId(event.target.value)}
            className="mt-2 block w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-sm font-medium normal-case tracking-normal text-text-primary"
          >
            {eligibleEvents.map((event) => (
              <option key={event.eventId} value={event.eventId}>
                {event.eventName}
                {event.eventDate
                  ? ` · ${new Date(event.eventDate).toLocaleDateString(
                      "es-AR"
                    )}`
                  : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {selectedEventId ? (
        <PostEventReportSection eventId={selectedEventId} />
      ) : (
        <EmptyState
          title="Seleccioná un evento"
          message="Elegí un evento finalizado para consultar su informe."
        />
      )}
    </div>
  );
}

function EventReportSummary({ report, collectionRate }) {
  const summary = report?.summary || {};
  const currency = summary.currency;
  const paidEntries = Number(summary.ticketsPaid ?? summary.ticketsSold ?? 0);
  const checkIns = Number(summary.checkIns || 0);
  const pendingEntries = Math.max(paidEntries - checkIns, 0);
  const pendingCollection = Number(summary.pendingCollection || 0);
  const refundedEntries = Number(summary.ticketsRefunded || 0);
  const hasPendingCollection =
    pendingCollection > 0 || Number(summary.ticketsPending || 0) > 0;
  const collectionNotice = hasPendingCollection
    ? {
        icon: Wallet,
        tone: "bg-warning/10 text-warning",
        title: "Cobros pendientes del evento",
        detail: `${formatCount(summary.ticketsPending)} entradas esperan cobro.`,
      }
    : {
        icon: CheckCircle2,
        tone: "bg-brand-primary/10 text-brand-primary",
        title: "Cobranza al día",
        detail: "No hay cobros pendientes en este evento.",
      };
  const attendanceNotice =
    paidEntries === 0
      ? {
          icon: UsersRound,
          tone: "bg-info/10 text-info",
          title: "Aún no hay asistentes para registrar",
          detail:
            "Cuando haya inscripciones pagadas, los check-ins se verán acá.",
        }
      : pendingEntries > 0
      ? {
          icon: UsersRound,
          tone: "bg-info/10 text-info",
          title: "Faltan check-ins por registrar",
          detail: `${formatCount(pendingEntries)} personas todavía no ingresaron al evento.`,
        }
      : {
          icon: CheckCircle2,
          tone: "bg-brand-primary/10 text-brand-primary",
          title: "Todos los asistentes ingresaron",
          detail: `${formatCount(checkIns)} check-ins registrados en este evento.`,
        };
  const refundNotice =
    refundedEntries > 0
      ? {
          icon: RotateCcw,
          tone: "bg-danger/10 text-danger",
          title: "Cancelaciones o reembolsos",
          detail: `${formatCount(refundedEntries)} entradas fueron reembolsadas o canceladas.`,
        }
      : null;
  const notices = [collectionNotice, attendanceNotice, refundNotice].filter(Boolean);
  const metrics = [
    {
      label: "Recaudación neta",
      value: formatCurrencyBreakdown(summary.totalIncome, currency, summary.totalsByCurrency, "totalIncome"),
      icon: DollarSign,
    },
    {
      label: "Entradas pagadas",
      value: formatCount(paidEntries),
      icon: Ticket,
    },
    {
      label: "Cobranza",
      value: `${collectionRate.toLocaleString("es-AR")}%`,
      icon: TrendingUp,
    },
    { label: "Inscripciones con check-in", value: formatCount(checkIns), icon: CheckCircle2 },
  ];
  return (
    <div className="space-y-5">
      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Indicadores principales del evento"
      >
        {metrics.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary">
              <Icon size={25} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-text-secondary">{label}</p>
              <p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">
                {value}
              </p>
            </div>
          </div>
        ))}
      </section>
      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.95fr)]">
        <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 md:p-6">
          <MonthlyBars
            items={report?.monthly || []}
            dailyItems={report?.daily || []}
            addonsTotal={report?.addons?.income || 0}
            currency={currency}
            title="Recaudación acumulada"
            subtitle="Cobros confirmados y adicionales de este evento."
          />
        </div>
        <aside
          className="rounded-xl border border-border bg-surface p-5 md:p-6"
          aria-labelledby="event-attention-title"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-primary/10 text-brand-primary">
              <Bell size={21} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="event-attention-title"
                className="text-lg font-semibold text-text-primary"
              >
                Atención del evento
              </h2>
              <p className="text-sm text-text-secondary">
                Cambios y tareas de esta operación.
              </p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {notices.map(({ icon: Icon, tone, title, detail }) => (
              <div
                key={title}
                className="rounded-xl border border-border-subtle bg-background/60 p-4"
              >
                <div className="flex gap-3">
                  <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${tone}`}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-text-primary">{title}</p>
                    <p className="mt-1 text-sm text-text-secondary">{detail}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </section>
    </div>
  );
}

function OrganizationSummary({
  report,
  activeEventCount,
  collectionRate,
  formatMoney,
  onCompare,
}) {
  const paidEntries = Number(
    report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0
  );
  const pendingCollection = Number(report?.summary?.pendingCollection || 0);
  const pendingEntries = Number(report?.summary?.ticketsPending || 0);
  const refundedEntries = Number(report?.summary?.ticketsRefunded || 0);
  const currency = report?.summary?.currency;
  const hasPendingCollection = pendingCollection > 0 || pendingEntries > 0;
  const organizationNotices = [
    hasPendingCollection
      ? {
          icon: Wallet,
          tone: "bg-warning/10 text-warning",
          title: "Cobranza por resolver",
          detail: `${formatCount(pendingEntries)} entradas por ${formatCurrencyBreakdown(pendingCollection, currency, report?.summary?.totalsByCurrency, "pendingCollection")} esperan cobro en la organización.`,
        }
      : {
          icon: CheckCircle2,
          tone: "bg-brand-primary/10 text-brand-primary",
          title: "Cobranza consolidada al día",
          detail: "No hay cobros pendientes entre los eventos seleccionados.",
        },
    activeEventCount > 0
      ? {
          icon: CalendarDays,
          tone: "bg-info/10 text-info",
          title: `${formatCount(activeEventCount)} ${activeEventCount === 1 ? "operación en curso" : "operaciones en curso"}`,
          detail: "Seguimiento centralizado de los eventos que están activos.",
        }
      : {
          icon: CalendarDays,
          tone: "bg-text-muted/10 text-text-secondary",
          title: "No hay operaciones activas",
          detail: "Creá o activá un evento cuando estés listo para comenzar.",
        },
    refundedEntries > 0
      ? {
          icon: RotateCcw,
          tone: "bg-danger/10 text-danger",
          title: "Movimientos de reembolso",
          detail: `${formatCount(refundedEntries)} entradas fueron reembolsadas o canceladas en la organización.`,
        }
      : {
          icon: CheckCircle2,
          tone: "bg-brand-primary/10 text-brand-primary",
          title: "Sin reembolsos recientes",
          detail: "No hay cancelaciones ni reembolsos para revisar.",
        },
  ];

  const metrics = [
    {
      label: "Recaudación neta",
      value: formatCurrencyBreakdown(report?.summary?.totalIncome, currency, report?.summary?.totalsByCurrency, "totalIncome"),
      icon: DollarSign,
    },
    {
      label: "Entradas pagadas",
      value: formatCount(paidEntries),
      icon: Ticket,
    },
    {
      label: "Cobranza",
      value: `${collectionRate.toLocaleString("es-AR")}%`,
      icon: TrendingUp,
    },
    {
      label: "Eventos activos",
      value: formatCount(activeEventCount),
      icon: CalendarDays,
    },
  ];

  return (
    <div className="space-y-5">
      <section
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        aria-label="Indicadores principales"
      >
        {metrics.map(({ label, value, icon: Icon }) => (
          <div
            key={label}
            className="flex min-h-28 items-center gap-4 rounded-xl border border-border bg-surface px-5 py-4"
          >
            <span className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-brand-primary/10 text-brand-primary">
              <Icon size={25} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm text-text-secondary">{label}</p>
              <p className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary">
                {value}
              </p>
            </div>
          </div>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,0.95fr)]">
        <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 md:p-6">
          <MonthlyBars
            items={report?.monthly || []}
            dailyItems={report?.daily || []}
            addonsTotal={report?.addons?.income || 0}
            currency={currency}
            title="Recaudación acumulada"
            subtitle="Cobros confirmados y adicionales de todos tus eventos."
          />
        </div>

        <aside
          className="rounded-xl border border-border bg-surface p-5 md:p-6"
          aria-labelledby="organization-attention-title"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-primary/10 text-brand-primary">
              <Bell size={21} aria-hidden="true" />
            </span>
            <div>
              <h2
                id="organization-attention-title"
                className="text-lg font-semibold text-text-primary"
              >
                Atención de la organización
              </h2>
              <p className="text-sm text-text-secondary">
                Resumen de las operaciones y cobros globales.
              </p>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {organizationNotices.map(({ icon: Icon, tone, title, detail }) => (
              <div
                key={title}
                className="rounded-xl border border-border-subtle bg-background/60 p-4"
              >
                <div className="flex gap-3">
                  <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${tone}`}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-text-primary">{title}</p>
                    <p className="mt-1 text-sm text-text-secondary">{detail}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </section>

      <GlobalEventsTable
        events={report?.events || []}
        currency={currency}
        onCompare={onCompare}
      />
    </div>
  );
}

export default function FinancialDashboardPage() {
  const { eventId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const isEventView = Boolean(eventId);
  const requestedReportTab = searchParams.get("tab");
  const attendanceFilters = {
    eventId: searchParams.get("event") || "",
    from: searchParams.get("from") || "",
    to: searchParams.get("to") || "",
  };
  const availableReportTabs = isEventView ? reportTabs : organizationReportTabs;
  const activeReportTab = availableReportTabs.some(
    (tab) => tab.id === requestedReportTab
  )
    ? requestedReportTab
    : "summary";
  const isOperationReport = isEventView && activeReportTab === "operations";
  const toast = useToast();
  const [report, setReport] = useState(null);
  const [eventStats, setEventStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState("");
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
      setError("");
      try {
        let url = isEventView
          ? `/api/events/${eventId}/finance-dashboard`
          : "/api/superadmin/owner-finance-dashboard";
        const response = await api.get(url);
        if (cancelled) return;
        setReport(response.data.data);
        if (isEventView) {
          try {
            const statsResponse = await api.get(`/api/events/${eventId}/stats`);
            if (!cancelled) setEventStats(statsResponse.data.data);
          } catch {
            if (!cancelled) setEventStats(null);
          }
        }
      } catch (err) {
        if (cancelled) return;
        const message =
          err.response?.data?.error?.message ||
          "No se pudo cargar el dashboard financiero.";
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

  const scopeTitle = isEventView
    ? "Reportes del evento"
    : "Reportes de la organización";
  const scopeSubtitle = isEventView
    ? "Resumen operativo y financiero exclusivo de este evento"
    : "Seguimiento financiero y comercial de tus eventos.";

  const categoryCards = useMemo(
    () => (report?.ticketCategories || []).slice(0, 8),
    [report]
  );
  const monthlyCards = report?.monthly || [];
  const activeEventCount = useMemo(
    () =>
      (report?.events || []).filter((event) =>
        ["active", "published"].includes(event.eventStatus)
      ).length,
    [report]
  );
  const totalCollectionBase =
    Number(report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0) +
    Number(report?.summary?.ticketsPending || 0) +
    Number(report?.summary?.ticketsRefunded || 0);
  const collectionRate =
    totalCollectionBase > 0
      ? Math.round(
          (Number(
            report?.summary?.ticketsPaid ?? report?.summary?.ticketsSold ?? 0
          ) /
            totalCollectionBase) *
            1000
        ) / 10
      : 0;

  const handleExport = async () => {
    if (isEventView) return;

    setExporting("xlsx");
    try {
      const exportUrl = "/api/superadmin/owner-finance-dashboard/export";

      const response = await api.get(exportUrl, {
        params: { page: 1, limit: 100 },
        responseType: "blob",
      });

      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);

      let filename = `reporte-financiero-${new Date().getTime()}.xlsx`;
      const contentDisposition = response.headers["content-disposition"];
      if (contentDisposition && contentDisposition.includes('filename="')) {
        const matches = /filename="([^"]+)"/.exec(contentDisposition);
        if (matches != null && matches[1]) filename = matches[1];
      }

      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();

      toast.success("Reporte descargado correctamente.");
    } catch (err) {
      console.error(err);
      let message = "No se pudo generar la exportación.";

      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          message = json.error?.message || json.message || message;
        } catch (e) {
          // fallback to default
        }
      } else {
        message = err.response?.data?.error?.message || err.message || message;
      }

      toast.error(message);
    } finally {
      setExporting("");
    }
  };

  return (
    <div className="relative flex h-screen bg-background page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} className="z-10" />
      <main className="relative z-10 min-w-0 flex-1 overflow-y-auto p-4 pt-[calc(env(safe-area-inset-top)+4.75rem)] custom-scrollbar sm:p-6 sm:pt-6 md:p-8">
        <div className="w-full">
          {!isOperationReport && <header className="mb-6 flex flex-col gap-5 border-b border-border-subtle pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              {!isEventView && (
                <p className="text-sm font-medium text-brand-primary">
                  Organización
                </p>
              )}
              <h1 className="mt-1 text-3xl font-bold tracking-[-0.035em] text-text-primary sm:text-4xl">
                {isEventView ? scopeTitle : "Reportes"}
              </h1>
              <p className="mt-1.5 text-base text-text-secondary">
                {scopeSubtitle}
              </p>
            </div>
            {!isEventView && (
              <div className="self-end sm:self-auto">
                <Button
                  variant="outline"
                  leftIcon={<Download size={18} aria-hidden="true" />}
                  onClick={handleExport}
                  disabled={Boolean(exporting)}
                >
                  {exporting ? "Exportando…" : "Exportar reporte"}
                </Button>
              </div>
            )}
          </header>}

          {!isOperationReport && <ReportTabs
            tabs={availableReportTabs}
            activeTab={activeReportTab}
            onChange={(tab) =>
              setSearchParams(tab === "summary" ? {} : { tab })
            }
          />}

          <PageErrorBanner
            message={error}
            onRetry={() => setRefreshKey((value) => value + 1)}
          />

          {loading ? (
            <PageLoader text="Cargando dashboard financiero..." />
          ) : report ? (
            activeReportTab !== "summary" ? (
              <div className="space-y-6">
                {isEventView && activeReportTab === "post-event" ? (
                  <FeatureGate
                    eventId={eventId}
                    feature={FEATURE_CODES.ADVANCED_ANALYTICS}
                    title="Informe post-evento"
                    description="Generá un reporte histórico y branded con los resultados consolidados del evento."
                    inline
                  >
                    <PostEventReportSection eventId={eventId} />
                  </FeatureGate>
                ) : null}
                {activeReportTab === "sales" && (
                  <OrganizationFinanceReport
                    report={report}
                    eventView={isEventView}
                    eventId={eventId}
                  />
                )}
                {!isEventView && activeReportTab === "post-event" && (
                  <OrganizationPostEventReportSection report={report} />
                )}
                {activeReportTab === "sales" ? null : isEventView &&
                  activeReportTab === "operations" ? (
                  <FeatureGate
                    eventId={eventId}
                    feature={FEATURE_CODES.OPERATIONAL_ANALYTICS}
                    title="Analítica operacional"
                    description="Entendé disponibilidad, cumplimiento y respuesta operativa con datos reales de tu evento."
                    inline
                  >
                    <OperationalAnalyticsContent
                      eventId={eventId}
                      onReportTabChange={(tab) => setSearchParams(tab === "summary" ? {} : { tab })}
                    />
                  </FeatureGate>
                ) : isEventView && activeReportTab === "checkin" ? (
                  <OrganizationAnalyticsSection
                    tab="checkin"
                    report={report}
                    filters={attendanceFilters}
                    fixedEventId={eventId}
                    fixedEventName={report?.events?.[0]?.eventName}
                    onFilterChange={(changes) => {
                      const next = new URLSearchParams(searchParams);
                      next.set("tab", "checkin");
                      ["from", "to"].forEach((key) => {
                        const value =
                          changes[key] !== undefined
                            ? changes[key]
                            : attendanceFilters[key];
                        if (value) next.set(key, value);
                        else next.delete(key);
                      });
                      setSearchParams(next);
                    }}
                  />
                ) : isEventView &&
                  !["sales", "checkin", "post-event"].includes(
                    activeReportTab
                  ) ? (
                  <FeatureGate
                    eventId={eventId}
                    feature={FEATURE_CODES.ADVANCED_ANALYTICS}
                    title="Analytics avanzados"
                    description="Compará ventas, asistencia y operación con datos reales de tu evento."
                    inline
                  >
                    <AnalyticsContent
                      eventId={eventId}
                      section={activeReportTab}
                    />
                  </FeatureGate>
                ) : !isEventView &&
                  ["sales", "post-event"].includes(activeReportTab) ? null : (
                  <OrganizationAnalyticsSection
                    tab={activeReportTab}
                    report={report}
                    filters={attendanceFilters}
                    selectedEventIds={(searchParams.get("compare") || "")
                      .split(",")
                      .filter(Boolean)}
                    onFilterChange={(changes) => {
                      const next = new URLSearchParams(searchParams);
                      next.set("tab", "checkin");
                      ["eventId", "from", "to"].forEach((key) => {
                        const queryKey = key === "eventId" ? "event" : key;
                        const value =
                          changes[key] !== undefined
                            ? changes[key]
                            : attendanceFilters[key];
                        if (value) next.set(queryKey, value);
                        else next.delete(queryKey);
                      });
                      setSearchParams(next);
                    }}
                  />
                )}
              </div>
            ) : !isEventView ? (
              <OrganizationSummary
                report={report}
                activeEventCount={activeEventCount}
                collectionRate={collectionRate}
                formatMoney={formatMoney}
                onCompare={(eventIds) => {
                  const next = new URLSearchParams(searchParams);
                  next.set("tab", "comparison");
                  next.set("compare", eventIds.join(","));
                  setSearchParams(next);
                }}
              />
            ) : (
              <>
                <EventReportSummary
                  report={report}
                  collectionRate={collectionRate}
                />
                <div className="hidden" aria-hidden="true">
                  {/* ── Stat Strips ── */}
                  <div className="mb-8 space-y-6">
                    <section aria-labelledby="real-metrics-title">
                      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                        <div>
                          <h2
                            id="real-metrics-title"
                            className="text-xs font-bold uppercase tracking-[0.18em] text-text-secondary"
                          >
                            REAL
                          </h2>
                          <p className="mt-1 text-xs text-text-muted">
                            Movimientos confirmados en entradas pagadas.
                          </p>
                        </div>
                      </div>
                      <StatStrip
                        compact
                        items={[
                          {
                            label: "Recaudación confirmada",
                            value: formatMoney(
                              report.summary.totalIncome,
                              report.summary.currency
                            ),
                            meta: "Valor base de entradas pagadas",
                            icon: DollarSign,
                            color: "success",
                            title:
                              "Valor base después de descuentos/add-ons y antes de la comisión de IdentifiKTe.",
                          },
                          {
                            label: "Entradas pagadas",
                            value: formatCount(
                              report.summary.ticketsPaid ??
                                report.summary.ticketsSold
                            ),
                            meta: "Incluye ventas, manuales y cortesías",
                            icon: Ticket,
                            color: "success",
                          },
                          {
                            label: "Ticket promedio cobrado",
                            value: formatMoney(
                              report.summary.averagePerRegistration,
                              report.summary.currency,
                              2
                            ),
                            meta: "Total cobrado al comprador por entrada",
                            icon: ReceiptText,
                            color: "default",
                          },
                        ]}
                      />
                    </section>
                    <section aria-labelledby="projection-metrics-title">
                      <div className="mb-3">
                        <h2
                          id="projection-metrics-title"
                          className="text-xs font-bold uppercase tracking-[0.18em] text-text-secondary"
                        >
                          PROYECCIÓN
                        </h2>
                        <p className="mt-1 text-xs text-text-muted">
                          Estimaciones basadas en capacidad, precio configurado
                          y adicionales.
                        </p>
                      </div>
                      <StatStrip
                        compact
                        items={[
                          {
                            label: "Proyección a capacidad",
                            value: formatMoney(
                              report.summary.projectedRevenue || 0,
                              report.summary.currency
                            ),
                            meta: "Capacidad × precio base",
                            icon: TrendingUp,
                            color: "metric",
                          },
                          {
                            label: "Pendientes de cobro",
                            value: formatMoney(
                              report.summary.pendingCollection,
                              report.summary.currency
                            ),
                            meta: `${formatCount(
                              report.summary.ticketsPending
                            )} entradas en espera`,
                            icon: Wallet,
                            color: "warning",
                          },
                          {
                            label: "Adicionales proyectados",
                            value: formatMoney(
                              report.addons?.projected || 0,
                              report.summary.currency
                            ),
                            meta: `Cobrados: ${formatMoney(
                              report.addons?.income || 0,
                              report.summary.currency
                            )}`,
                            icon: PlusCircle,
                            color: "info",
                          },
                        ]}
                      />
                    </section>
                  </div>
                  <div className="hidden">
                    <StatStrip
                      items={[
                        {
                          label: "Recaudación actual",
                          value: formatMoney(
                            report.summary.totalIncome,
                            report.summary.currency
                          ),
                          meta: report.summary.feePercent
                            ? `Neto: ${formatMoney(
                                report.summary.totalIncome *
                                  (1 - report.summary.feePercent / 100),
                                report.summary.currency
                              )}`
                            : null,
                          icon: DollarSign,
                          color: "success",
                        },
                        {
                          label: "Ingreso proyectado",
                          value: formatMoney(
                            (report.summary.projectedRevenue || 0) +
                              (report.addons?.projected || 0),
                            report.summary.currency
                          ),
                          meta: `Base + Adicionales`,
                          icon: TrendingUp,
                          color: "metric",
                        },
                        {
                          label: "Ingresos por adicionales",
                          value: formatMoney(
                            report.addons?.income || 0,
                            report.summary.currency
                          ),
                          meta: `Proyectado: ${formatMoney(
                            report.addons?.projected || 0,
                            report.summary.currency
                          )}`,
                          icon: PlusCircle,
                          color: "info",
                        },
                      ]}
                    />
                    <StatStrip
                      items={[
                        {
                          label: "Pendientes de cobro",
                          value: formatMoney(
                            report.summary.pendingCollection,
                            report.summary.currency
                          ),
                          meta: `${formatCount(
                            report.summary.ticketsPending
                          )} inscripciones en espera`,
                          icon: Wallet,
                          color: "warning",
                        },
                        {
                          label: "Inscripciones pagadas",
                          value: formatCount(report.summary.ticketsSold),
                          meta: "Con comprobante de pago",
                          icon: Ticket,
                          color: "success",
                        },
                        {
                          label: "Ticket Promedio",
                          value: formatMoney(
                            report.summary.averagePerRegistration,
                            report.summary.currency,
                            2
                          ),
                          meta: "Gasto promedio por persona",
                          icon: ReceiptText,
                          color: "default",
                        },
                      ]}
                    />
                  </div>

                  {/* ── Main Layout ── */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                    {/* Chart (takes 2 or 3 columns depending on categories) */}
                    <section
                      className={`${
                        !isEventView || categoryCards.length === 0
                          ? "lg:col-span-3"
                          : "lg:col-span-2"
                      } border-y border-border-subtle bg-surface/20 px-1 py-7 md:px-3`}
                    >
                      <MonthlyBars
                        items={monthlyCards}
                        dailyItems={report?.daily || []}
                        addonsTotal={report?.addons?.income || 0}
                        currency={report?.summary?.currency}
                        title={
                          isEventView
                            ? "Evolución del saldo neto del evento"
                            : "Evolución del saldo neto consolidado"
                        }
                        subtitle={
                          isEventView
                            ? "Cobros acumulados, menos reembolsos, a lo largo del tiempo."
                            : "Cobros acumulados, menos reembolsos, de todos tus eventos."
                        }
                      />
                    </section>

                    {/* Categories Breakdown */}
                    {isEventView && categoryCards.length > 0 && (
                      <div className="bg-surface border border-border rounded-xl p-6 flex flex-col">
                        <div className="mb-6">
                          <h2 className="text-base font-semibold text-text-primary">
                            Ingresos por categoría
                          </h2>
                          <p className="text-xs text-text-secondary mt-1">
                            Comparativa de facturación por tipo de entrada.
                          </p>
                        </div>
                        <div className="flex-1">
                          <MetricBars
                            items={categoryCards}
                            labelKey="ticketCategory"
                            valueKey="income"
                            noteKey="averagePrice"
                            noteFormatter={(value) =>
                              `Promedio ${formatMoney(
                                value,
                                report?.summary?.currency,
                                2
                              )}`
                            }
                            colorClass="bg-brand-primary"
                            currency={report?.summary?.currency}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ── Addons Table ── */}
                  {isEventView && report.addons?.details?.length > 0 && (
                    <div className="bg-surface border border-border rounded-xl overflow-hidden mb-8 flex flex-col">
                      <div className="p-5 border-b border-border-subtle bg-surface-elevated">
                        <h2 className="text-base font-semibold text-text-primary flex items-center gap-2">
                          <PlusCircle size={18} className="text-text-muted" />
                          Estado de Adicionales
                        </h2>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-background border-b border-border">
                            <tr>
                              <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                                Opción Extra
                              </th>
                              <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                                Disponibilidad
                              </th>
                              <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider">
                                Recaudado
                              </th>
                              <th className="px-5 py-3 text-[11px] font-semibold text-text-secondary uppercase tracking-wider hidden sm:table-cell">
                                Proyección Total
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border-subtle">
                            {report.addons.details.map((addon, i) => {
                              const hasLimit = addon.limit != null;
                              const percentage =
                                hasLimit && addon.limit > 0
                                  ? Math.min(
                                      100,
                                      Math.round(
                                        (addon.consumed / addon.limit) * 100
                                      )
                                    )
                                  : 0;

                              return (
                                <tr
                                  key={i}
                                  className="hover:bg-surface-hover transition-colors"
                                >
                                  <td className="px-5 py-4">
                                    <div className="font-semibold text-text-primary mb-1">
                                      {addon.name}
                                    </div>
                                    <span className="text-[11px] font-medium text-text-muted">
                                      {formatMoney(
                                        addon.price,
                                        report?.summary?.currency
                                      )}{" "}
                                      c/u
                                    </span>
                                  </td>
                                  <td className="px-5 py-4">
                                    {hasLimit ? (
                                      <div className="w-full max-w-[200px]">
                                        <div className="flex justify-between text-xs mb-1.5">
                                          <span className="font-semibold text-text-primary">
                                            {addon.consumed} vendidos
                                          </span>
                                          <span className="text-text-muted">
                                            de {addon.limit}
                                          </span>
                                        </div>
                                        <div className="w-full bg-input-background rounded-full h-1.5 overflow-hidden">
                                          <div
                                            className={`h-full rounded-full ${
                                              percentage >= 100
                                                ? "bg-danger"
                                                : percentage >= 80
                                                ? "bg-warning"
                                                : "bg-brand-primary"
                                            }`}
                                            style={{ width: `${percentage}%` }}
                                          ></div>
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1.5 text-sm">
                                        <span className="text-text-primary font-semibold">
                                          {addon.consumed}
                                        </span>
                                        <span className="text-text-secondary">
                                          vendidos
                                        </span>
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-5 py-4 font-bold text-success">
                                    {formatMoney(
                                      addon.income,
                                      report?.summary?.currency
                                    )}
                                  </td>
                                  <td className="px-5 py-4 text-text-secondary hidden sm:table-cell font-medium">
                                    {hasLimit
                                      ? formatMoney(
                                          addon.projected,
                                          report?.summary?.currency
                                        )
                                      : "-"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )
          ) : (
            <EmptyState
              icon={TrendingUp}
              title="No hay datos"
              message="No se pudo cargar la información."
            />
          )}
        </div>
      </main>
    </div>
  );
}
