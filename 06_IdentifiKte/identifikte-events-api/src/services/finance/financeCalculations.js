const primitives = require('./financePrimitives');
const { buildFinanceReport } = require('./reportComposition');
const { buildPlatformFinanceReport } = require('./platformComposition');
module.exports = { ...primitives, buildFinanceReport, buildPlatformFinanceReport };
