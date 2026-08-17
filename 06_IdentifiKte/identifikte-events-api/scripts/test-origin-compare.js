import https from 'https';

// Test WITHOUT Origin header (like my previous scripts)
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
  }
};

const req = https.request(options, res => {
  console.log(`WITHOUT Origin => STATUS: ${res.statusCode}`);
  let body = '';
  res.on('data', d => { body += d; });
  res.on('end', () => {
    console.log('BODY:', body.substring(0, 200));
    console.log('\n--- Now testing WITH Origin header ---\n');
    
    // Test WITH Origin header (like browser)
    const options2 = {
      ...options,
      headers: {
        ...options.headers,
        'Origin': 'https://admin.identifikte.app',
      }
    };

    const req2 = https.request(options2, res2 => {
      console.log(`WITH Origin => STATUS: ${res2.statusCode}`);
      let body2 = '';
      res2.on('data', d => { body2 += d; });
      res2.on('end', () => {
        console.log('BODY:', body2.substring(0, 200));
      });
    });
    req2.write(data);
    req2.end();
  });
});

req.write(data);
req.end();
