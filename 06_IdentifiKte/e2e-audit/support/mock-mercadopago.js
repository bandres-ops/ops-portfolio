const http = require('node:http');

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  const refundsMatch = req.url.match(/^\/v1\/payments\/e2e-payment-(.+)\/refunds$/);
  if (req.method === 'GET' && refundsMatch) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify([]));
    return;
  }

  const match = req.url.match(/^\/v1\/payments\/e2e-payment-(.+)$/);
  if (req.method === 'GET' && match) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: `e2e-payment-${match[1]}`,
      status: 'approved',
      collector_id: 'e2e-seller',
      external_reference: match[1],
      transaction_amount: 1575,
      currency_id: 'ARS',
    }));
    return;
  }

  res.writeHead(404);
  res.end();
});

server.listen(3999, '127.0.0.1', () => {
  process.stdout.write('Mercado Pago E2E mock listening on 3999\n');
});
