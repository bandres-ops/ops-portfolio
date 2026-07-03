const axios = require('axios');

const main = async () => {
  try {
    const loginRes = await axios.post('http://127.0.0.1:3000/api/auth/login', {
      email: 'administracion@lalujaneta.com',
      password: 'Password123!'
    });
    const token = loginRes.data.data.accessToken;

    const api = axios.create({
      baseURL: 'http://127.0.0.1:3000',
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    try {
      const res = await api.post('/api/organization/billing/subscription/change-plan', { newPlanId: '75c8eefc-ce99-4d38-a629-34d18737fd13' });
      console.log('Change Plan:', res.status, res.data);
    } catch (e) {
      console.error('Change Plan Error:', e.response ? e.response.status : e.message, e.response?.data);
    }
  } catch (err) {
    console.error('Login Error:', err.message);
  }
};
main();
