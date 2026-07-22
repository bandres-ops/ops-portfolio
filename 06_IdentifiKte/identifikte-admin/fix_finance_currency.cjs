const fs = require('fs');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\pages\\FinancialDashboardPage.jsx';
let content = fs.readFileSync(file, 'utf8');

// Fix the invalid currency code issue
content = content.replace(/formatMoney\(value, 2\)/g, "formatMoney(value, report?.summary?.currency, 2)");
content = content.replace(/formatMoney\(row\.averagePerRegistration, 2\)/g, "formatMoney(row.averagePerRegistration, report?.summary?.currency, 2)");

// Also fix the ones that are missing the currency parameter
content = content.replace(/\{formatMoney\(value\)\}/g, "{formatMoney(value, report?.summary?.currency)}");
content = content.replace(/\{formatMoney\(entry\.value\)\}/g, "{formatMoney(entry.value, report?.summary?.currency)}");
content = content.replace(/formatMoney\(report\?\.summary\?\.totalIncome\)/g, "formatMoney(report?.summary?.totalIncome, report?.summary?.currency)");
content = content.replace(/formatMoney\(topEvent\?\.income\)/g, "formatMoney(topEvent?.income, report?.summary?.currency)");
content = content.replace(/\{formatMoney\(row\.income\)\}/g, "{formatMoney(row.income, report?.summary?.currency)}");
content = content.replace(/\{formatMoney\(row\.pendingCollection\)\}/g, "{formatMoney(row.pendingCollection, report?.summary?.currency)}");

fs.writeFileSync(file, content, 'utf8');
console.log("Updated FinancialDashboardPage.jsx with correct currency formats");
