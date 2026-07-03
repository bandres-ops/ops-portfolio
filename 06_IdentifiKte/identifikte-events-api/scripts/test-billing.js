require('dotenv').config();
const { login } = require('../src/controllers/authController');
const httpMocks = require('node-mocks-http');
const db = require('../src/config/database');
const { getActiveSubscription, getInvoices } = require('../src/controllers/billingController');
const { tenantStore } = require('../src/middleware/tenantContext');

const main = async () => {
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    
    await tenantStore.run({ organizationId: orgId, user: { role: 'owner' } }, async () => {
      
      const req1 = httpMocks.createRequest();
      const res1 = httpMocks.createResponse();
      try {
        await getActiveSubscription(req1, res1, (err) => console.log('sub err:', err));
        console.log('subscription:', res1._getJSONData());
      } catch (e) {
        console.log('sub exception:', e);
      }

      const req2 = httpMocks.createRequest();
      const res2 = httpMocks.createResponse();
      try {
        await getInvoices(req2, res2, (err) => console.log('inv err:', err));
        console.log('invoices:', res2._getJSONData());
      } catch (e) {
        console.log('inv exception:', e);
      }
      
    });
    
  } catch (err) {
    console.error(err);
  } finally {
    await db.pool.end();
  }
};

main();
