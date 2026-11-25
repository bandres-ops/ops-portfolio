const { registrationSortFields } = require('../../../validation/requestSchemas');
const registrationSortColumns = registrationSortFields.reduce((acc, field) => {
  acc[field] = field;
  return acc;
}, {});
module.exports = { registrationSortColumns };
