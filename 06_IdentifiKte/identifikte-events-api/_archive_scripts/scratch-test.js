const jwt = require('jsonwebtoken');
const http = require('http');
const fs = require('fs');
require('dotenv').config();

const token = jwt.sign(
  { id: 'e490a49e-53a3-4e4a-9d42-d16bca0bc0af', role: 'superadmin' },
  process.env.JWT_SECRET,
  { expiresIn: '1h' }
);

const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
const postData = '--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="test.jpg"\r\nContent-Type: image/jpeg\r\n\r\n\r\n--' + boundary + '--\r\n';

const req = http.request({
  hostname: 'localhost',
  port: 3000,
  path: '/api/events/6ec8c516-787e-4ee0-b79d-42c74810ee26/settings/upload-logo',
  method: 'POST',
  headers: {
    'Content-Type': 'multipart/form-data; boundary=' + boundary,
    'Authorization': 'Bearer ' + token,
    'Content-Length': Buffer.byteLength(postData)
  }
}, res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => console.log('STATUS:', res.statusCode, 'BODY:', d));
});

req.on('error', e => console.error(e));
req.write(postData);
req.end();
