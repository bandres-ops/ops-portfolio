export function getAddonFilterOptions(schema) {
  if (!schema) return [];

  const fields = Array.isArray(schema?.fields)
    ? schema.fields
    : (Array.isArray(schema) ? schema : (Array.isArray(schema?.sections) ? schema.sections : []))
      .flatMap((section) => Array.isArray(section?.fields) ? section.fields : []);

  const options = [];
  for (const field of fields) {
    if ((field.type === 'select' || field.type === 'radio') && Array.isArray(field.options) && field.options.length > 0) {
      if (!field.options.some((option) => option.price != null || option.limit != null)) continue;
      for (const option of field.options) {
        if (!option.value) continue;
        options.push({
          label: `${field.label}: ${option.label || option.value}`,
          filterKey: `${field.key}::${option.value}`,
        });
      }
    } else if (field.type === 'checkbox' && (field.price != null || field.limit != null)) {
      options.push({
        label: `${field.label}: Sí`,
        filterKey: `${field.key}::__checked__`,
      });
    }
  }

  return options;
}

export function filterRegistrationsByAddon(registrations, filterAddon) {
  if (!filterAddon) return registrations;
  const separatorIndex = filterAddon.indexOf('::');
  if (separatorIndex === -1) return registrations;

  const key = filterAddon.slice(0, separatorIndex);
  const value = filterAddon.slice(separatorIndex + 2);
  return registrations.filter((registration) => {
    const additionalData = registration.additional_data || {};
    if (value === '__checked__') {
      const selected = additionalData[key];
      return selected === true || selected === 'true' || selected === 'on' || selected === 1;
    }
    return String(additionalData[key] || '') === value;
  });
}

export function getPaymentRate(stats) {
  if (!stats) return 0;
  return Math.round((parseInt(stats.paid, 10) / Math.max(parseInt(stats.total, 10), 1)) * 100);
}

export function getStatusLabel(value) {
  if (value === 'paid') return 'Pagados';
  if (value === 'pending') return 'Pendientes';
  if (value === 'failed') return 'Fallidos';
  if (value === 'incident') return 'Con incidencia';
  if (value === 'manual_approved') return 'Aprobados manuales';
  if (value === 'refunded') return 'Reembolsadas';
  return 'Todos';
}
