require('dotenv').config();
const StorageFactory = require('../src/services/storage/StorageFactory');
const provider = StorageFactory.getInstance();
console.log('Class name:', provider.constructor.name);
