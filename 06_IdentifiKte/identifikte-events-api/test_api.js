require('dotenv').config();
const axios = require('axios');
const db = require('./src/config/database');
(async () => {
  try {
    const user = await db.query("SELECT email FROM users WHERE role = 'superadmin' LIMIT 1");
    const email = user.rows[0].email;
    const res = await axios.post('https://identifikte-api.onrender.com/api/auth/login', {
      email,
      password: 'password123'
    });
    
    const token = res.data.data.token;
    
    const res2 = await axios.get('https://identifikte-api.onrender.com/api/events/d6a16b53-0dd8-471b-a3cd-b6843f5bc42a/registrations?search=bri&limit=10&skipStats=true', {
      headers: { Authorization: 'Bearer ' + token }
    });
    console.log("Success:", JSON.stringify(res2.data, null, 2));
  } catch (err) {
    console.error("Error:", err.response?.data || err.message);
  }
  process.exit(0);
})();
