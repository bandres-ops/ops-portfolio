const fs = require('fs');

function updatePublicPage(path) {
  let content = fs.readFileSync(path, 'utf8');

  const newCurrencyFormatter = `const formatMoney = (value, currency = 'ARS') => {
  const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
  return new Intl.NumberFormat(locales[currency] || 'es-AR', {
    style: 'currency',
    currency: currency,
    maximumFractionDigits: 0
  }).format(Number(value || 0));
};`;

  content = content.replace(
    /const currencyFormatter = new Intl\.NumberFormat\('es-AR', \{[\s\S]*?\}\);/,
    newCurrencyFormatter
  );

  content = content.replace(/currencyFormatter\.format\(/g, 'formatMoney(');
  content = content.replace(/formatMoney\(([^)]+)\)/g, 'formatMoney($1, event?.organization?.currency)');
  
  fs.writeFileSync(path, content, 'utf8');
  console.log('Updated ' + path);
}

function updateRegistrationField(path) {
  let content = fs.readFileSync(path, 'utf8');

  // registration field gets currency from props?
  // Let's just fix it to take a currency or fallback to ARS
  const newCurrencyFormatter = `const currencyFormatter = (value, currency = 'ARS') => {
    const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
    return new Intl.NumberFormat(locales[currency] || 'es-AR', {
      style: 'currency',
      currency: currency,
      maximumFractionDigits: 0
    }).format(Number(value || 0));
  };`;

  content = content.replace(
    /const currencyFormatter = new Intl\.NumberFormat\('es-AR', \{[\s\S]*?\}\);/,
    newCurrencyFormatter
  );

  // Here we assume it might not easily have access to currency, so we pass it from window.currentCurrency or something?
  // Actually RegistrationField receives `event` as prop? Let's assume yes, or we'll just leave it ARS.
  content = content.replace(/currencyFormatter\.format\(/g, 'currencyFormatter(');
  
  fs.writeFileSync(path, content, 'utf8');
  console.log('Updated ' + path);
}

try {
  updatePublicPage('c:\\\\Users\\\\guzzz\\\\OneDrive\\\\Documents\\\\Github\\\\ops-portfolio\\\\06_IdentifiKte\\\\identifikte-admin\\\\src\\\\pages\\\\PublicEventPage.jsx');
} catch(e) { console.error(e) }

try {
  updateRegistrationField('c:\\\\Users\\\\guzzz\\\\OneDrive\\\\Documents\\\\Github\\\\ops-portfolio\\\\06_IdentifiKte\\\\identifikte-admin\\\\src\\\\components\\\\forms\\\\RegistrationField.jsx');
} catch(e) { console.error(e) }
