const { normalizeSlug } = require('./normalizeSlug.js');
const crypto = require('crypto');
const generateSlug = (name) => `${normalizeSlug(name)}-${crypto.randomBytes(3).toString('hex')}`;
module.exports = { generateSlug };
