const db = require('./src/config/database');
const { getRegistrations } = require('./src/controllers/adminController');

(async () => {
  try {
    const req = {
      params: { eventId: '9f7390ee-877a-4a4e-aab1-f0318163a293' },
      query: { page: 1, limit: 50, sort: 'created_at' }
    };
    const res = {
      json: (data) => console.log('Success'),
    };
    const next = (err) => console.error('Error in next():', err.message);

    await getRegistrations(req, res, next);
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    process.exit(0);
  }
})();
