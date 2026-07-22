const fs = require('fs');

function updatePage(path) {
  let content = fs.readFileSync(path, 'utf8');

  const newFormatMoney = `const formatMoney = (n, currency = 'ARS') => {
    const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
    return new Intl.NumberFormat(locales[currency] || 'es-AR', { style: 'currency', currency }).format(n || 0);
  };`;

  content = content.replace(
    /const formatMoney = \(n\) =>[\s\S]*?\}\)\.format\(n \|\| 0\);/,
    newFormatMoney
  );

  content = content.replace(/formatMoney\(event\.stats\.revenue\)/g, 'formatMoney(event.stats.revenue, event.organization?.currency)');
  
  fs.writeFileSync(path, content, 'utf8');
  console.log('Updated ' + path);
}

updatePage('c:\\\\Users\\\\guzzz\\\\OneDrive\\\\Documents\\\\Github\\\\ops-portfolio\\\\06_IdentifiKte\\\\identifikte-admin\\\\src\\\\pages\\\\SuperAdminPage.jsx');
updatePage('c:\\\\Users\\\\guzzz\\\\OneDrive\\\\Documents\\\\Github\\\\ops-portfolio\\\\06_IdentifiKte\\\\identifikte-admin\\\\src\\\\pages\\\\SuperAdminEventsPage.jsx');
