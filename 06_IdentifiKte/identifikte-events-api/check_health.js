const axios = require('axios');
async function check() {
  try {
    const res = await axios.get('https://api.identifikte.app/health');
    console.log('Health:', res.data);
  } catch(e) {
    console.log('Health fail:', e.message);
  }
}
check();
