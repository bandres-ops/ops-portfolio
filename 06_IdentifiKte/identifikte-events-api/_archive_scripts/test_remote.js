require('dotenv').config();
const jwt = require('jsonwebtoken');
const axios = require('axios');
const db = require('./src/config/database');
(async () => {
  try {
    const user = await db.query("SELECT id FROM users WHERE role = 'superadmin' LIMIT 1");
    const userId = user.rows[0].id;
    const token = jwt.sign({ id: userId, role: 'superadmin' }, process.env.JWT_SECRET, { expiresIn: '1h' });
    
    const res = await axios.get('https://identifikte-api.onrender.com/api/events/d6a16b53-0dd8-471b-a3cd-b6843f5bc42a/registrations?search=bri&limit=10&skipStats=true', {
      headers: { Authorization: 'Bearer ' + token }
    });
    console.log('Success:', res.status, res.data.data.registrations.length);
  } catch (err) {
    console.error('Error status:', err.response?.status, err.response?.data);
  }
  process.exit(0);
})();
