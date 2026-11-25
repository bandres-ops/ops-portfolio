const auditFailureSql = `(
  COALESCE(NULLIF(a.details->>'status_code', '')::int, 200) >= 400
  OR LOWER(COALESCE(a.details->>'success', 'true')) = 'false'
  OR COALESCE(a.details->>'error', '') <> ''
  OR LOWER(COALESCE(a.details->>'result', a.details->>'outcome', '')) ~ '(failed|error)'
)`;
module.exports = { auditFailureSql };
