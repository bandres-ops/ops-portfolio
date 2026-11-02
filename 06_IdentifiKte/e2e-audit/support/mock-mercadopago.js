const http = require('node:http');

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  const refundsMatch = pathname.match(/^\/v1\/payments\/e2e-payment-([0-9a-f-]{36})-([0-9]+(?:\.[0-9]+)?)\/refunds$/i);
  if (req.method === 'GET' && refundsMatch) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify([]));
    return;
  }

  const match = pathname.match(/^\/v1\/payments\/e2e-payment-([0-9a-f-]{36})-([0-9]+(?:\.[0-9]+)?)$/i);
  if (req.method === 'GET' && match) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({
      id: `e2e-payment-${match[1]}-${match[2]}`,
      status: 'approved',
      collector_id: 'e2e-seller',
      external_reference: match[1],
      transaction_amount: Number(match[2]),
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
