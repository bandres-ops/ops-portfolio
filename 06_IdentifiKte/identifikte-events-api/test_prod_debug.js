const axios = require('axios');
async function test() {
  while (true) {
    try {
      const res = await axios.get('https://api.identifikte.app/api/auth/debug');
      if (res.data) {
        console.log('Success:', res.data);
        break;
      }
    } catch(e) {
      if (e.response && e.response.status === 404) {
        console.log('Waiting for deploy...');
      } else {
        console.log('Failed:', e.response ? e.response.status : e.message);
      }
    }
    await new Promise(r => setTimeout(r, 5000));
  }
}
test();
