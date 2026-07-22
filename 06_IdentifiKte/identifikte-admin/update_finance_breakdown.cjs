const fs = require('fs');

// 1. Update financeController.js
const financeFile = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-events-api\\src\\controllers\\financeController.js';
let financeContent = fs.readFileSync(financeFile, 'utf8');

financeContent = financeContent.replace(
  "const orgRes = await db.query('SELECT currency FROM organizations WHERE id = $1', [organizationId]);",
  "const orgRes = await db.query('SELECT o.currency, COALESCE((p.limits->>\\'marketplace_fee_percent\\')::numeric, 8) AS fee_percent FROM organizations o LEFT JOIN plans p ON o.active_plan_id = p.id WHERE o.id = $1', [organizationId]);"
);

financeContent = financeContent.replace(
  "const currency = orgRes.rows[0]?.currency || 'ARS';",
  "const currency = orgRes.rows[0]?.currency || 'ARS';\n    const feePercent = orgRes.rows[0]?.fee_percent || 8;"
);

financeContent = financeContent.replace(
  "currency,",
  "currency,\n          feePercent,"
);

fs.writeFileSync(financeFile, financeContent, 'utf8');
console.log("Updated financeController.js");

// 2. Update FinancialDashboardPage.jsx
const dashboardFile = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\pages\\FinancialDashboardPage.jsx';
let dashboardContent = fs.readFileSync(dashboardFile, 'utf8');

// I will create a custom tooltip/note for the StatCards
const statCardReplacement = `
const StatCard = ({ icon: Icon, label, value, note, colorClass, bgClass, breakdown }) => (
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
);
`;

dashboardContent = dashboardContent.replace(
  /const StatCard = \(\{ icon: Icon, label, value, note, colorClass, bgClass \}\) => \([\s\S]*?\n\);\n/,
  statCardReplacement.trim() + '\n\n'
);

// Now update the usages in the JSX:
// Ingresos totales
dashboardContent = dashboardContent.replace(
  /<StatCard\n\s*icon=\{DollarSign\}\n\s*label="Ingresos totales"\n\s*value=\{formatMoney\(report\.summary\.totalIncome, report\.summary\.currency\)\}\n\s*note="Dinero cobrado por ventas"\n\s*colorClass="text-brand-primary"\n\s*bgClass="bg-brand-primary\/10"\n\s*\/>/g,
  `<StatCard
                icon={DollarSign}
                label="Ingresos totales"
                value={formatMoney(report.summary.totalIncome, report.summary.currency)}
                note="Dinero cobrado por ventas"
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

// Ingreso Proyectado
dashboardContent = dashboardContent.replace(
  /<StatCard\n\s*icon=\{TrendingUp\}\n\s*label="Ingreso Proyectado"\n\s*value=\{formatMoney\(report\.summary\.projectedRevenue, report\.summary\.currency\)\}\n\s*note="Venta total de aforo"\n\s*colorClass="text-semantic-info"\n\s*bgClass="bg-semantic-info\/10"\n\s*\/>/g,
  `<StatCard
                icon={TrendingUp}
                label="Ingreso Proyectado"
                value={formatMoney(report.summary.projectedRevenue, report.summary.currency)}
                note="Venta total de aforo"
                colorClass="text-semantic-info"
                bgClass="bg-semantic-info/10"
                breakdown={report.summary.feePercent ? {
                  gross: formatMoney(report.summary.projectedRevenue, report.summary.currency),
                  feePercent: report.summary.feePercent,
                  commission: formatMoney(report.summary.projectedRevenue * (report.summary.feePercent / 100), report.summary.currency),
                  net: formatMoney(report.summary.projectedRevenue * (1 - report.summary.feePercent / 100), report.summary.currency)
                } : null}
              />`
);

fs.writeFileSync(dashboardFile, dashboardContent, 'utf8');
console.log("Updated FinancialDashboardPage.jsx");
