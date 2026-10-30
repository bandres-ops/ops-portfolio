const path = require('node:path');

const { configureTestEnvironment } = require('./testEnvironment');

configureTestEnvironment();

const { server } = require(path.resolve(__dirname, '../../identifikte-events-api/src/index.js'));
server.listen(Number(process.env.PORT), '127.0.0.1', () => {
  process.stdout.write(`E2E API listening on ${process.env.PORT}\n`);
});
