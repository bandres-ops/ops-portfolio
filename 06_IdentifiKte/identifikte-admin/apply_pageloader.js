const fs = require('fs');
const path = require('path');

const srcPath = 'c:/Users/guzzz/OneDrive/Documents/Github/ops-portfolio/06_IdentifiKte/identifikte-admin/src';

const filesToUpdate = [
  'pages/CashlessVendorsPage.jsx',
  'pages/FinancialDashboardPage.jsx',
  'pages/PublicEventPage.jsx',
  'pages/SaaSSuperAdminPage.jsx',
  'pages/StaffManagementPage.jsx',
  'pages/SuperAdminPage.jsx',
  'pages/EventFormBuilderPage.jsx',
  'pages/OperationalMapPage.jsx',
  'pages/ConfigurationPage.jsx',
  'pages/AuditLogPage.jsx',
  'pages/AdminsPage.jsx',
  'pages/settings/OrgBillingPage.jsx',
  'pages/settings/OrgDomainPage.jsx',
  'pages/settings/OrgIdentityPage.jsx'
];

filesToUpdate.forEach(file => {
  const absolutePath = path.join(srcPath, file);
  if (fs.existsSync(absolutePath)) {
    let content = fs.readFileSync(absolutePath, 'utf8');
    let original = content;

    if (!content.includes('PageLoader')) {
      const importRegex = /import .* from .*/g;
      let match;
      let lastImportIndex = -1;
      while ((match = importRegex.exec(content)) !== null) {
        lastImportIndex = match.index + match[0].length;
      }
      
      const importLevel = file.includes('settings/') ? '../../' : '../';
      const importStatement = `\nimport { PageLoader } from '${importLevel}components/ui/PageLoader';`;
      
      if (lastImportIndex !== -1) {
        content = content.substring(0, lastImportIndex) + importStatement + content.substring(lastImportIndex);
      } else {
        content = importStatement + '\n' + content;
      }
    }

    const regex1 = /<div[^>]*>\s*<Loader[^>]*\/>\s*<p[^>]*>(Cargando[^<]*)<\/p>\s*<\/div>/gi;
    content = content.replace(regex1, (match, p1) => `<PageLoader text="${p1}" />`);

    const regex2 = /<p[^>]*>(Cargando[^<]*)<\/p>/gi;
    content = content.replace(regex2, (match, p1) => `<PageLoader text="${p1}" />`);
    
    const regex3 = /<div[^>]*>(Cargando[^<]*)<\/div>/gi;
    content = content.replace(regex3, (match, p1) => `<PageLoader text="${p1}" />`);
    
    const regex4 = /\{\s*loading\s*\?\s*\(?\s*['"]?Cargando[^'"]*['"]?\s*\)?\s*:\s*/gi;
    // Handle plain text like: {loading ? 'Cargando...' :
    // Too complex with regex, better doing the ones matched above.

    if (content !== original) {
      fs.writeFileSync(absolutePath, content, 'utf8');
      console.log('Updated ' + file);
    }
  }
});
