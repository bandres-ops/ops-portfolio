const axios = require('axios');
async function test() {
  try {
    const res = await axios.post('https://api.identifikte.app/api/auth/password-reset/request', {
      email: 'administracion@lalujaneta.com'
    });
    console.log('Success:', res.data);
  } catch(e) {
    console.log('Failed:', e.response ? e.response.status : e.message);
    if(e.response) console.log(e.response.data);
  }
}
test();
