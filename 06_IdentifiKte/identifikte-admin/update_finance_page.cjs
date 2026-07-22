const fs = require('fs');
const path = require('path');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\pages\\FinancialDashboardPage.jsx';
let content = fs.readFileSync(file, 'utf8');

const newFormatMoney = `const formatMoney = (value, currency = 'ARS', fractionDigits = 0) => {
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
    currency: currency,
    maximumFractionDigits: fractionDigits,
    minimumFractionDigits: fractionDigits,
  }).format(Number(value || 0));
};`;

content = content.replace(
  /const formatMoney = \(value, fractionDigits = 0\) =>[\s\S]*?\}\)\.format\(Number\(value \|\| 0\)\);/,
  newFormatMoney
);

// Replace calls
// formatMoney(report.summary.totalIncome) -> formatMoney(report.summary.totalIncome, report.summary.currency)
content = content.replace(/formatMoney\((report\.summary\.[^,)]+)\)/g, 'formatMoney($1, report.summary.currency)');
content = content.replace(/formatMoney\((report\.summary\.[^,)]+), 2\)/g, 'formatMoney($1, report.summary.currency, 2)');

// TopEvent format money
content = content.replace(/formatMoney\((report\.topEvent\.[^,)]+)\)/g, 'formatMoney($1, report.summary.currency)');

// Event list mapping
content = content.replace(/formatMoney\(event\.([^,)]+)\)/g, 'formatMoney(event.$1, report.summary.currency)');

// Categories mapping
content = content.replace(/formatMoney\(cat\.([^,)]+)\)/g, 'formatMoney(cat.$1, report.summary.currency)');

// Monthly mapping
content = content.replace(/formatMoney\(data\.([^,)]+)\)/g, 'formatMoney(data.$1, report.summary.currency)');

fs.writeFileSync(file, content, 'utf8');
console.log("Updated FinancialDashboardPage.jsx");
