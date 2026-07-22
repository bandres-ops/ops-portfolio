const fs = require('fs');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\pages\\FinancialDashboardPage.jsx';
let content = fs.readFileSync(file, 'utf8');

// 1. Fix MetricBars definition
content = content.replace(
  /function MetricBars\(\{ items, labelKey, valueKey, noteKey, noteFormatter, colorClass = 'bg-brand-primary', emptyLabel = 'Sin datos' \}\) \{/g,
  "function MetricBars({ items, labelKey, valueKey, noteKey, noteFormatter, colorClass = 'bg-brand-primary', emptyLabel = 'Sin datos', currency = 'ARS' }) {"
);

// Inside MetricBars, replace report?.summary?.currency with currency
// We know it's at line 113. We can just replace the specific formatMoney call.
// Wait, we can't easily target just MetricBars, but we can target the exact string since it's the only one inside it.
content = content.replace(
  /\{formatMoney\(value, report\?\.summary\?\.currency\)\}/g,
  "{formatMoney(value, currency)}"
);

// 2. Fix MonthlyBars definition
content = content.replace(
  /function MonthlyBars\(\{ items \}\) \{/g,
  "function MonthlyBars({ items, currency = 'ARS' }) {"
);

// Inside MonthlyBars (CustomTooltip), replace report?.summary?.currency with currency
content = content.replace(
  /\{formatMoney\(entry\.value, report\?\.summary\?\.currency\)\}/g,
  "{formatMoney(entry.value, currency)}"
);

// 3. Add currency prop to component invocations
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

fs.writeFileSync(file, content, 'utf8');
console.log("Fixed MetricBars and MonthlyBars ReferenceError");
