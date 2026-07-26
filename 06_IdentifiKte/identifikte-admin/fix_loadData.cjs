const fs = require('fs');
let content = fs.readFileSync('src/pages/settings/OrgBillingPage.jsx', 'utf8');

const target = `      const [subRes, plansRes, invRes, mpRes] = await Promise.all([
        api.get('/api/organization/billing/subscription'),
        // using public endpoint or superadmin bypass, ideally a public one exists for plans
        api.get('/api/organization/billing/plans').catch(() => ({ data: { data: [] }})),
        api.get('/api/organization/billing/invoices'),
        api.get('/api/organization/billing/mercadopago/status').catch(() => ({ data: { data: { isConnected: false } } }))
      ]);`;

const replacement = `      const [subRes, plansRes, invRes, mpRes] = await Promise.all([
        api.get('/api/organization/billing/subscription').catch(err => {
          console.error('Subscription error', err);
          return { data: { data: null } };
        }),
        api.get('/api/organization/billing/plans').catch(err => {
          console.error('Plans error', err);
          return { data: { data: [] } };
        }),
        api.get('/api/organization/billing/invoices').catch(err => {
          console.error('Invoices error', err);
          return { data: { data: [] } };
        }),
        api.get('/api/organization/billing/mercadopago/status').catch(err => {
          console.error('MP error', err);
          return { data: { data: { isConnected: false } } };
        })
      ]);`;

if (content.includes(target)) {
  content = content.replace(target, replacement);
  fs.writeFileSync('src/pages/settings/OrgBillingPage.jsx', content, 'utf8');
  console.log('Successfully updated loadData');
} else {
  // Try matching line by line if line endings differ
  const regex = /const \[subRes, plansRes, invRes, mpRes\] = await Promise\.all\(\[[\s\S]*?\]\);/m;
  if (regex.test(content)) {
    content = content.replace(regex, replacement);
    fs.writeFileSync('src/pages/settings/OrgBillingPage.jsx', content, 'utf8');
    console.log('Successfully updated loadData via regex');
  } else {
    console.log('Could not find target block');
  }
}
