const { getActiveSubscription, getInvoices } = require('./src/controllers/billingController');
const { tenantStore } = require('./src/middleware/tenantContext');

const mockReq = {};
const mockRes = {
  json: (data) => console.log('Response:', data),
  status: (code) => { console.log('Status:', code); return mockRes; }
};
const mockNext = (err) => {
  if (err) console.error('Next called with error:', err.message, err.stack);
  else console.log('Next called successfully');
};

const runTest = async () => {
  const context = { organizationId: 'c5bebc65-63b2-4685-9381-0b1351645d59' }; // Use the ID we saw in the DB
  tenantStore.run(context, async () => {
    console.log('Testing getActiveSubscription...');
    await getActiveSubscription(mockReq, mockRes, mockNext);

    console.log('Testing getInvoices...');
    await getInvoices(mockReq, mockRes, mockNext);
  });
};

runTest();
