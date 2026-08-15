const calculateDiff = (oldData, newData, config) => {
  if (!oldData || !newData || !config) return [];

  const changes = [];

  for (const { field, label, transform, ignoreIfEmpty } of config) {
    const oldVal = oldData[field];
    const newVal = newData[field];

    if (newVal === undefined) continue; // Si no vino en el request, no cambió

    // Función segura para stringificar objetos o fechas
    const safeStringify = (val) => {
      if (val === null || val === undefined || val === '') return 'Sin valor';
      if (typeof val === 'object') {
        if (val instanceof Date) return val.toISOString();
        return JSON.stringify(val);
      }
      return String(val);
    };

    let beforeRaw = safeStringify(oldVal);
    let afterRaw = safeStringify(newVal);

    if (beforeRaw !== afterRaw) {
      if (ignoreIfEmpty && (beforeRaw === 'Sin valor' || beforeRaw === '{}' || beforeRaw === '""') && 
          (afterRaw === 'Sin valor' || afterRaw === '{}' || afterRaw === '""')) {
        continue;
      }
      
      let beforeFinal = transform ? transform(oldVal) : beforeRaw;
      let afterFinal = transform ? transform(newVal) : afterRaw;

      // Handle nulls returned by transform
      if (beforeFinal === null || beforeFinal === undefined || beforeFinal === '') beforeFinal = 'Sin valor';
      if (afterFinal === null || afterFinal === undefined || afterFinal === '') afterFinal = 'Sin valor';

      changes.push({
        field,
        label,
        before: beforeFinal,
        after: afterFinal,
      });
    }
  }

  return changes;
};

module.exports = {
  calculateDiff,
};
