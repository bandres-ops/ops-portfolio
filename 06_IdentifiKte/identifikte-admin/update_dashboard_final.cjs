const fs = require('fs');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\pages\\FinancialDashboardPage.jsx';
let content = fs.readFileSync(file, 'utf8');

// The StatCard definition
const statCardDefStr = `const StatCard = ({ icon: Icon, label, value, note, colorClass, bgClass }) => (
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
      </div>
    </CardContent>
  </Card>
);`;

const newStatCardDef = `const StatCard = ({ icon: Icon, label, value, note, colorClass, bgClass, breakdown }) => (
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

content = content.replace(statCardDefStr, newStatCardDef);

const oldTotalIncomeCard = `<StatCard
                icon={DollarSign}
                label="Ingresos totales"
                value={formatMoney(report.summary.totalIncome, report.summary.currency)}
                note="Cobrado en el rango disponible"
                colorClass="text-brand-primary"
                bgClass="bg-brand-primary/10"
              />`;

const newTotalIncomeCard = `<StatCard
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
              />`;

content = content.replace(oldTotalIncomeCard, newTotalIncomeCard);

const oldProjectedCard = `<StatCard
                icon={TrendingUp}
                label="Ingreso Proyectado"
                value={formatMoney(report.summary.projectedRevenue, report.summary.currency)}
                note={\`Vs Real: \${report.summary.revenueVsProjected || 0}%\`}
                colorClass="text-purple-600"
                bgClass="bg-purple-600/10"
              />`;

const newProjectedCard = `<StatCard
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
              />`;

content = content.replace(oldProjectedCard, newProjectedCard);

fs.writeFileSync(file, content, 'utf8');
console.log("Updated FinancialDashboardPage.jsx with fixed string matching");
