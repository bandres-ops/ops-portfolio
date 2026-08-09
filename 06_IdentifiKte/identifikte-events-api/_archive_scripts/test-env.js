require('dotenv').config();
const StorageFactory = require('./src/services/storage/StorageFactory');

async function test() {
  const url = StorageFactory.getInstance().getPublicUrl('test-key.png');
  console.log('PUBLIC URL:', url);
  process.exit(0);
}

test().catch(console.error);
