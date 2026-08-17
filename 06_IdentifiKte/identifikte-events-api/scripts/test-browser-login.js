import https from 'https';

// Simulating exact browser request with Origin header
const data = JSON.stringify({
  email: 'administracion@lalujaneta.com',
  password: 'lalujaneta2026'
});

const options = {
  hostname: 'api.identifikte.app',
  port: 443,
  path: '/api/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data),
    'Origin': 'https://admin.identifikte.app',
    'Referer': 'https://admin.identifikte.app/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'
  }
};

const req = https.request(options, res => {
  console.log(`STATUS: ${res.statusCode}`);
  console.log('HEADERS:', JSON.stringify(res.headers, null, 2));
  
  let body = '';
  res.on('data', d => { body += d; });
  res.on('end', () => {
    try {
      const parsed = JSON.parse(body);
      console.log('\nRESPONSE:', JSON.stringify(parsed, null, 2).substring(0, 500));
    } catch {
      console.log('\nRAW RESPONSE:', body.substring(0, 500));
    }
  });
});

req.on('error', error => {
  console.error('REQUEST ERROR:', error);
});

req.write(data);
req.end();
