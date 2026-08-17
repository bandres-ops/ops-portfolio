import https from 'https';

const data = JSON.stringify({
  email: 'administracion@lalujaneta.com ', // with trailing space
  password: 'lalujaneta2026'
});

const options = {
  hostname: 'api.identifikte.app',
  port: 443,
  path: '/api/auth/login',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = https.request(options, res => {
  console.log(`statusCode: ${res.statusCode}`);

  res.on('data', d => {
    process.stdout.write(d);
  });
});

req.on('error', error => {
  console.error(error);
});

req.write(data);
req.end();
