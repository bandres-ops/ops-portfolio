require('dotenv').config();
const db = require('../src/config/database');
const { getInvoices } = require('../src/services/billing/billingService');

const main = async () => {
  try {
    const invoices = await getInvoices('00000000-0000-0000-0000-000000000001');
    console.log('Invoices:', invoices);
  } catch (err) {
    console.error('Error fetching invoices:', err);
  } finally {
    await db.pool.end();
  }
};

main();
