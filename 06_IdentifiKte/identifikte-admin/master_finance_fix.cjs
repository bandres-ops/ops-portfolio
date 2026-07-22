const fs = require('fs');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\pages\\FinancialDashboardPage.jsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Fix formatMoney definition
content = content.replace(
  /const formatMoney = \(value, maximumFractionDigits = 0\) =>[\s\S]*?\}\)\.format\(Number\(value \|\| 0\)\);/,
  `const formatMoney = (value, currency = 'ARS', fractionDigits = 0) => {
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
};`
);

// 2. Add currency support to MetricBars and MonthlyBars
content = content.replace(
  /function MetricBars\(\{ items, labelKey, valueKey, noteKey, noteFormatter, colorClass = 'bg-brand-primary', emptyLabel = 'Sin datos' \}\) \{/g,
  "function MetricBars({ items, labelKey, valueKey, noteKey, noteFormatter, colorClass = 'bg-brand-primary', emptyLabel = 'Sin datos', currency = 'ARS' }) {"
);
content = content.replace(
  /function MonthlyBars\(\{ items \}\) \{/g,
  "function MonthlyBars({ items, currency = 'ARS' }) {"
);

// Format replacements
content = content.replace(/\{formatMoney\(value\)\}/g, "{formatMoney(value, currency)}");
content = content.replace(/\{formatMoney\(entry\.value\)\}/g, "{formatMoney(entry.value, currency)}");
content = content.replace(/formatMoney\(report\?\.summary\?\.totalIncome\)/g, "formatMoney(report?.summary?.totalIncome, report?.summary?.currency)");
content = content.replace(/formatMoney\(topEvent\?\.income\)/g, "formatMoney(topEvent?.income, report?.summary?.currency)");
content = content.replace(/\{formatMoney\(row\.income\)\}/g, "{formatMoney(row.income, report?.summary?.currency)}");
content = content.replace(/\{formatMoney\(row\.pendingCollection\)\}/g, "{formatMoney(row.pendingCollection, report?.summary?.currency)}");
content = content.replace(/formatMoney\(value, 2\)/g, "formatMoney(value, report?.summary?.currency, 2)");
content = content.replace(/formatMoney\(row\.averagePerRegistration, 2\)/g, "formatMoney(row.averagePerRegistration, report?.summary?.currency, 2)");
content = content.replace(/formatMoney\(report\.summary\.totalIncome\)/g, "formatMoney(report.summary.totalIncome, report.summary.currency)");
content = content.replace(/formatMoney\(report\.summary\.projectedRevenue\)/g, "formatMoney(report.summary.projectedRevenue, report.summary.currency)");
content = content.replace(/formatMoney\(report\.summary\.pendingCollection\)/g, "formatMoney(report.summary.pendingCollection, report.summary.currency)");
content = content.replace(/formatMoney\(report\.summary\.averagePerRegistration, 2\)/g, "formatMoney(report.summary.averagePerRegistration, report.summary.currency, 2)");

// 3. Inject currency prop
content = content.replace(
  /<MonthlyBars items=\{monthlyCards\} \/>/g,
  "<MonthlyBars items={monthlyCards} currency={report?.summary?.currency} />"
);
content = content.replace(
  /<MetricBars\s+items=\{eventCards\}/g,
  "<MetricBars\n                  currency={report?.summary?.currency}\n                  items={eventCards}"
);
content = content.replace(
  /<MetricBars\s+items=\{ticketCategories\}/g,
  "<MetricBars\n                  currency={report?.summary?.currency}\n                  items={ticketCategories}"
);

// 4. Update StatCard Definition
const statCardReplacement = `const StatCard = ({ icon: Icon, label, value, note, colorClass, bgClass, breakdown }) => (
  <Card elevated hover className={\`group border border-border-subtle hover:border-[\${colorClass.replace('text-', '')}]/30 hover:shadow-md transition-all duration-300 bg-surface-base\`}>
    <CardContent className="p-6 pt-6 flex flex-col justify-between h-full">
      <div className="flex items-start justify-between mb-2">
        <div className="text-sm font-medium text-text-secondary tracking-wide uppercase pr-2">{label}</div>
        <div className={\`p-2 rounded-lg flex items-center justify-center \${bgClass} \${colorClass}\`}>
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
);`;

content = content.replace(/const StatCard = \(\{[\s\S]*?\n\);\n/g, statCardReplacement + '\n');

// 5. Update StatCards invocations using regex that matches the label
const replaceCard = (label, regexStr, replacement) => {
  const regex = new RegExp(regexStr, 'g');
  content = content.replace(regex, replacement);
}

replaceCard(
  'Ingresos totales',
  '<StatCard\\s*icon=\\{DollarSign\\}\\s*label="Ingresos totales"[\\s\\S]*?\\/>',
  `<StatCard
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
              />`
);

replaceCard(
  'Ingreso Proyectado',
  '<StatCard\\s*icon=\\{TrendingUp\\}\\s*label="Ingreso Proyectado"[\\s\\S]*?\\/>',
  `<StatCard
                icon={TrendingUp}
                label="Ingreso Proyectado"
                value={formatMoney(report.summary.projectedRevenue, report.summary.currency)}
                note={\`Vs Real: \${report.summary.revenueVsProjected || 0}%\`}
                colorClass="text-purple-600"
                bgClass="bg-purple-600/10"
                breakdown={report.summary.feePercent ? {
                  gross: formatMoney(report.summary.projectedRevenue, report.summary.currency),
                  feePercent: report.summary.feePercent,
                  commission: formatMoney(report.summary.projectedRevenue * (report.summary.feePercent / 100), report.summary.currency),
                  net: formatMoney(report.summary.projectedRevenue * (1 - report.summary.feePercent / 100), report.summary.currency)
                } : null}
              />`
);

fs.writeFileSync(file, content, 'utf8');
console.log("Applied final format with breakdown");
