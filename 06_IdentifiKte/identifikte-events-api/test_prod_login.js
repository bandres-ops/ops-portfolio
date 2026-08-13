const axios = require('axios');

async function testLogin() {
  try {
    const response = await axios.post('https://api.identifikte.app/api/auth/login', {
      email: 'administracion@lalujaneta.com',
      password: 'lalujaneta2026'
    });
    console.log('Success:', response.data);
  } catch (error) {
    console.error('Failed:');
    if (error.response) {
      console.error(error.response.status, error.response.data);
    } else {
      console.error(error.message);
    }
  }
}
testLogin();
