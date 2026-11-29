const { normalizeRegistrationFormSchema, projectSchemaByMode, buildRegistrationFormValidationSchema } = require('../registrationFormSchema');
const repository = require('../../repositories/readiness/eventReadinessRepository');
const MAX_REVIEWED = 10000;
const normalizedName = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase();
const inspectRegistration = (row, validator, labels = {}) => {
  const result = validator.safeParse({ ...row, ...(row.additional_data || {}) });
  const fields = result.success ? [] : [...new Set(result.error.issues.map(issue => labels[issue.path[0]] || String(issue.path[0] || 'formulario')))];
  const nameMismatch = row.profile_name && row.card_data?._name_override !== true
    && normalizedName(row.profile_name) !== normalizedName(row.full_name);
  return { fields, nameMismatch: Boolean(nameMismatch) };
};
const reviewRegistrationData = async (client, organizationId, event) => {
  const schema = projectSchemaByMode(normalizeRegistrationFormSchema(event.registration_form_schema), event.registration_mode);
  const validator = buildRegistrationFormValidationSchema(schema);
  const labels = Object.fromEntries(schema.fields.map(field => [field.key, field.label]));
  let after = '00000000-0000-0000-0000-000000000000';
  const result = { reviewed: 0, incomplete: 0, nameMismatch: 0, samples: [], truncated: false };
  while (result.reviewed < MAX_REVIEWED) {
    const rows = await repository.registrationBatch(client, organizationId, event.id, after, Math.min(501, MAX_REVIEWED - result.reviewed + 1));
    for (const row of rows.slice(0, 500)) {
      const inspection = inspectRegistration(row, validator, labels);
      result.reviewed++;
      if (inspection.fields.length) result.incomplete++;
      if (inspection.nameMismatch) result.nameMismatch++;
      if ((inspection.fields.length || inspection.nameMismatch) && result.samples.length < 20) {
        result.samples.push({ registrationId: row.id, name: String(row.full_name || 'Sin nombre').slice(0, 160), ...inspection });
      }
      after = row.id;
    }
    if (rows.length <= 500) return result;
  }
  result.truncated = true;
  return result;
};
module.exports = { reviewRegistrationData, inspectRegistration, MAX_REVIEWED };
