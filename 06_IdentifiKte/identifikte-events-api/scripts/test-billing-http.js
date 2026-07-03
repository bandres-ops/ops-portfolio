const http = require('http');

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/api/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  }
};

const req = http.request(options, res => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const cookies = res.headers['set-cookie'];
    const authData = JSON.parse(data);
    const token = authData.data.accessToken;

    const subReq = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/organization/billing/subscription',
      method: 'GET',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Cookie': cookies
      }
    }, subRes => {
      let subData = '';
      subRes.on('data', chunk => subData += chunk);
      subRes.on('end', () => console.log('SUB:', subRes.statusCode, subData));
    });
    subReq.end();
    
    const invReq = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/organization/billing/invoices',
      method: 'GET',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Cookie': cookies
      }
    }, invRes => {
      let invData = '';
      invRes.on('data', chunk => invData += chunk);
      invRes.on('end', () => console.log('INV:', invRes.statusCode, invData));
    });
    invReq.end();
  });
});

req.write(JSON.stringify({ email: 'administracion@lalujaneta.com', password: 'Password123!' }));
req.end();
