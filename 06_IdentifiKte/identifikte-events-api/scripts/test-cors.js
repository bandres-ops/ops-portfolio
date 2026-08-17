import https from 'https';

// Test with OPTIONS preflight to see CORS headers
const options = {
  hostname: 'api.identifikte.app',
  port: 443,
  path: '/api/auth/login',
  method: 'OPTIONS',
  headers: {
    'Origin': 'https://admin.identifikte.app',
    'Access-Control-Request-Method': 'POST',
    'Access-Control-Request-Headers': 'content-type',
  }
};

const req = https.request(options, res => {
  console.log(`OPTIONS STATUS: ${res.statusCode}`);
  console.log('Access-Control-Allow-Origin:', res.headers['access-control-allow-origin']);
  console.log('Access-Control-Allow-Credentials:', res.headers['access-control-allow-credentials']);
  console.log('Access-Control-Allow-Methods:', res.headers['access-control-allow-methods']);
  console.log('Access-Control-Allow-Headers:', res.headers['access-control-allow-headers']);
  
  let body = '';
  res.on('data', d => { body += d; });
  res.on('end', () => {
    if (body) console.log('\nBODY:', body.substring(0, 300));
  });
});

req.on('error', error => {
  console.error('ERROR:', error);
});

req.end();
