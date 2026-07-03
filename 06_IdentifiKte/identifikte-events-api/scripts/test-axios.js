const axios = require('axios');

const main = async () => {
  try {
    const loginRes = await axios.post('http://127.0.0.1:3000/api/auth/login', {
      email: 'administracion@lalujaneta.com',
      password: 'Password123!'
    });
    const token = loginRes.data.data.accessToken;
    const cookie = loginRes.headers['set-cookie'];

    const api = axios.create({
      baseURL: 'http://127.0.0.1:3000',
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: cookie
      }
    });

    try {
      const subRes = await api.get('/api/organization/billing/subscription');
      console.log('Sub:', subRes.status, subRes.data);
    } catch (e) {
      console.error('Sub Error:', e.response ? e.response.status : e.message);
    }

    try {
      const invRes = await api.get('/api/organization/billing/invoices');
      console.log('Inv:', invRes.status, invRes.data);
    } catch (e) {
      console.error('Inv Error:', e.response ? e.response.status : e.message);
    }

    try {
      const plansRes = await api.get('/api/superadmin/saas/plans');
      console.log('Plans:', plansRes.status, plansRes.data);
    } catch (e) {
      console.error('Plans Error:', e.response ? e.response.status : e.message);
    }

  } catch (err) {
    console.error('Login Error:', err.message);
  }
};
main();
