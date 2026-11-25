const isAuditFailure = (details = {}) =>
  Number(details.status_code || 200) >= 400 ||
  details.success === false ||
  Boolean(details.error) ||
  /(failed|error)/i.test(String(details.result || details.outcome || ''));
module.exports = { isAuditFailure };
