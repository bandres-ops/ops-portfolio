const { AppError } = require('../../middleware/errorHandler');
const validateAddonCapacity = ({ normalizedSchema, additionalData, consumedOptions }) => {
  for (const field of normalizedSchema.fields) {
    if (['select', 'radio'].includes(field.type)) {
      const selectedVal = additionalData[field.key];
      if (selectedVal) {
        const option = field.options?.find((o) => String(o.value) === String(selectedVal));
        if (option && option.limit != null) {
          const consumed = consumedOptions[field.key]?.[option.value] || 0;
          if (consumed >= option.limit) {
            throw new AppError(`La opción "${option.label}" se encuentra agotada.`, 409, 'OPTION_SOLD_OUT');
          }
        }
      }
    } else if (field.type === 'checkbox') {
      const isChecked = additionalData[field.key];
      if (isChecked && field.limit != null) {
        const consumed = consumedOptions[field.key]?.count || 0;
        if (consumed >= field.limit) {
          throw new AppError(`La opción "${field.label}" se encuentra agotada.`, 409, 'OPTION_SOLD_OUT');
        }
      }
    }
  }
};
module.exports = { validateAddonCapacity };
