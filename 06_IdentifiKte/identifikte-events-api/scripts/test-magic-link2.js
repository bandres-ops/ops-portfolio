const axios = require('axios');

async function test() {
  try {
    const res = await axios.post('http://localhost:8080/api/attendee/auth/request-magic-link', {
      email: 'test@example.com'
    });
    console.log('STATUS:', res.status);
    console.log('DATA:', res.data);
  } catch (err) {
    console.error('ERROR STATUS:', err.response?.status);
    console.error('ERROR DATA:', err.response?.data);
  }
}

test();
