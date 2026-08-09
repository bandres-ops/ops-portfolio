require('dotenv').config({ path: './identifikte-events-api/.env' });
const jwt = require('jsonwebtoken');
const token = jwt.sign({ id: '00000000-0000-0000-0000-000000000000', role: 'superadmin' }, process.env.JWT_SECRET || 'secret', { expiresIn: '1h' });
console.log(token);
