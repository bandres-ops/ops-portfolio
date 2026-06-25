const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');

const REGISTRATION_FIELD_TYPES = ['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number'];
const RESERVED_REGISTRATION_KEYS = ['full_name', 'email', 'phone', 'ticket_type'];

const DEFAULT_REGISTRATION_FORM_SCHEMA = {
  version: 1,
  title: 'Formulario de inscripcion',
  description: 'Datos requeridos para registrar a cada asistente.',
  submitLabel: 'Enviar inscripcion',
  fields: [
    {
      id: 'full_name',
      key: 'full_name',
      label: 'Nombre completo',
      type: 'text',
      required: true,
      placeholder: 'Tu nombre y apellido',
      helpText: '',
      order: 0,
      system: true,
      locked: true,
      options: [],
      min: null,
      max: null,
      step: null,
      defaultValue: '',
    },
    {
      id: 'email',
      key: 'email',
      label: 'Email',
      type: 'text',
      required: true,
      placeholder: 'tu@email.com',
      helpText: '',
      order: 1,
      system: true,
      locked: true,
      options: [],
      min: null,
      max: null,
      step: null,
      defaultValue: '',
    },
    {
      id: 'phone',
      key: 'phone',
      label: 'Telefono',
      type: 'text',
      required: true,
      placeholder: '+54 11 1234 5678',
      helpText: '',
      order: 2,
      system: true,
      locked: true,
      options: [],
      min: null,
      max: null,
      step: null,
      defaultValue: '',
    },
    {
      id: 'ticket_type',
      key: 'ticket_type',
      label: 'Tipo de entrada',
      type: 'text',
      required: true,
      placeholder: 'General',
      helpText: '',
      order: 3,
      system: true,
      locked: true,
      options: [],
      min: null,
      max: null,
      step: null,
      defaultValue: '',
    },
  ],
};

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const normalizeFieldKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

const normalizeFieldOptions = (options = []) => {
  if (!Array.isArray(options)) return [];

  return options
    .map((option, index) => {
      if (!isRecord(option)) return null;

      const label = String(option.label ?? option.value ?? '').trim();
      const value = String(option.value ?? option.label ?? '').trim();

      if (!label || !value) return null;

      return {
        id: option.id || `${value}-${index}`,
        label,
        value,
      };
    })
    .filter(Boolean);
};

const normalizeField = (field, index, { locked = false } = {}) => {
  if (!isRecord(field)) {
    return null;
  }

  const type = String(field.type || '').trim();
  if (!REGISTRATION_FIELD_TYPES.includes(type)) {
    return null;
  }

  const key = normalizeFieldKey(field.key);
  const label = String(field.label || '').trim();
  if (!key || !label) {
    return null;
  }

  const required = Boolean(field.required);
  const options = normalizeFieldOptions(field.options);
  const system = Boolean(field.system || locked);
  const isLocked = Boolean(field.locked || locked || system);

  return {
    id: String(field.id || crypto.randomUUID()),
    key,
    label,
    type,
    required,
    placeholder: field.placeholder == null ? '' : String(field.placeholder),
    helpText: field.helpText == null ? '' : String(field.helpText),
    order: Number.isInteger(field.order) ? field.order : index,
    system,
    locked: isLocked,
    options: ['select', 'radio'].includes(type) ? options : [],
    min: field.min == null || field.min === '' ? null : Number(field.min),
    max: field.max == null || field.max === '' ? null : Number(field.max),
    step: field.step == null || field.step === '' ? null : Number(field.step),
    defaultValue: field.defaultValue ?? '',
  };
};

const mergeWithDefaults = (incoming = {}) => {
  const fieldsByKey = new Map();
  const normalizedIncomingFields = Array.isArray(incoming.fields)
    ? incoming.fields.map((field, index) => normalizeField(field, index)).filter(Boolean)
    : [];

  for (const field of normalizedIncomingFields) {
    if (!fieldsByKey.has(field.key)) {
      fieldsByKey.set(field.key, field);
    }
  }

  const mergedFields = DEFAULT_REGISTRATION_FORM_SCHEMA.fields.map((defaultField, index) => {
    const current = fieldsByKey.get(defaultField.key);
    if (!current) {
      return { ...defaultField, order: index };
    }

    return {
      ...defaultField,
      ...current,
      id: defaultField.id,
      key: defaultField.key,
      type: defaultField.type,
      system: true,
      locked: true,
      order: index,
    };
  });

  const customFields = normalizedIncomingFields.filter(
    (field) => !RESERVED_REGISTRATION_KEYS.includes(field.key)
  );

  const allFields = [...mergedFields, ...customFields.map((field, index) => ({
    ...field,
    order: mergedFields.length + index,
  }))];

  return allFields
    .sort((left, right) => {
      const orderDelta = Number(left.order || 0) - Number(right.order || 0);
      if (orderDelta !== 0) return orderDelta;
      return left.label.localeCompare(right.label);
    })
    .map((field, index) => ({
      ...field,
      order: index,
      options: ['select', 'radio'].includes(field.type) ? normalizeFieldOptions(field.options) : [],
      min: field.min == null || Number.isNaN(Number(field.min)) ? null : Number(field.min),
      max: field.max == null || Number.isNaN(Number(field.max)) ? null : Number(field.max),
      step: field.step == null || Number.isNaN(Number(field.step)) ? null : Number(field.step),
    }));
};

const normalizeRegistrationFormSchema = (input) => {
  if (!isRecord(input)) {
    return JSON.parse(JSON.stringify(DEFAULT_REGISTRATION_FORM_SCHEMA));
  }

  return {
    version: Number.isInteger(input.version) && input.version > 0 ? input.version : 1,
    title: input.title == null ? DEFAULT_REGISTRATION_FORM_SCHEMA.title : String(input.title).trim() || DEFAULT_REGISTRATION_FORM_SCHEMA.title,
    description:
      input.description == null
        ? DEFAULT_REGISTRATION_FORM_SCHEMA.description
        : String(input.description).trim(),
    submitLabel:
      input.submitLabel == null
        ? DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel
        : String(input.submitLabel).trim() || DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel,
    fields: mergeWithDefaults(input),
  };
};

const parseBoolean = (value) => {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const lowered = value.trim().toLowerCase();
    if (['true', '1', 'yes', 'on'].includes(lowered)) return true;
    if (['false', '0', 'no', 'off', ''].includes(lowered)) return false;
  }
  return Boolean(value);
};

const parseDateValue = (value) => {
  const text = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
};

const validateFieldValue = (field, rawValue) => {
  const isEmpty =
    rawValue == null ||
    (typeof rawValue === 'string' && rawValue.trim() === '') ||
    (Array.isArray(rawValue) && rawValue.length === 0);

  if (isEmpty) {
    if (field.required) {
      return { error: { path: [field.key], message: `${field.label} es obligatorio`, code: 'too_small' } };
    }
    return { value: field.type === 'checkbox' ? false : null };
  }

  if (field.type === 'checkbox') {
    const value = parseBoolean(rawValue);
    if (field.required && !value) {
      return { error: { path: [field.key], message: `${field.label} es obligatorio`, code: 'custom' } };
    }
    return { value };
  }

  if (field.type === 'number') {
    const value = typeof rawValue === 'number' ? rawValue : Number(String(rawValue).trim());
    if (!Number.isFinite(value)) {
      return { error: { path: [field.key], message: `${field.label} debe ser un numero valido`, code: 'invalid_type' } };
    }
    if (field.min != null && value < field.min) {
      return { error: { path: [field.key], message: `${field.label} debe ser mayor o igual a ${field.min}`, code: 'too_small' } };
    }
    if (field.max != null && value > field.max) {
      return { error: { path: [field.key], message: `${field.label} debe ser menor o igual a ${field.max}`, code: 'too_big' } };
    }
    return { value };
  }

  if (field.type === 'date') {
    const value = parseDateValue(rawValue);
    if (!value) {
      return { error: { path: [field.key], message: `${field.label} debe ser una fecha valida`, code: 'invalid_string' } };
    }
    return { value };
  }

  const value = String(rawValue).trim();
  if (!value) {
    return { error: { path: [field.key], message: `${field.label} es obligatorio`, code: 'too_small' } };
  }

  if ((field.type === 'select' || field.type === 'radio') && Array.isArray(field.options) && field.options.length > 0) {
    const allowedValues = new Set(field.options.map((option) => option.value));
    if (!allowedValues.has(value)) {
      return {
        error: {
          path: [field.key],
          message: `${field.label} tiene una opcion invalida`,
          code: 'invalid_enum_value',
        },
      };
    }
  }

  return { value };
};

const validateRegistrationSubmission = (schemaInput, body) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const details = [];
  const additionalData = isRecord(body.additional_data) ? body.additional_data : {};

  const coreValues = {};

  for (const field of schema.fields) {
    if (!RESERVED_REGISTRATION_KEYS.includes(field.key)) {
      continue;
    }

    const sourceValue = body[field.key] !== undefined ? body[field.key] : additionalData[field.key];

    const result = validateFieldValue(field, sourceValue);
    if (result.error) {
      details.push(result.error);
      continue;
    }

    if (RESERVED_REGISTRATION_KEYS.includes(field.key)) {
      coreValues[field.key] = result.value;
    }
  }

  if (details.length > 0) {
    throw new AppError('Datos de inscripcion invalidos', 400, 'VALIDATION_ERROR', details);
  }

  const customData = {};

  const evaluateFieldLogic = (fieldLogic, currentData) => {
    if (!fieldLogic || !fieldLogic.showIf) return true;
    const { field, equals } = fieldLogic.showIf;
    if (!field) return true;
    const targetValue = currentData[field];
    return targetValue === equals;
  };

  for (const field of schema.fields) {
    if (RESERVED_REGISTRATION_KEYS.includes(field.key)) {
      continue;
    }

    const rawValue = additionalData[field.key];
    
    // Evaluate logic based on coreValues and already processed customData
    // We assume fields are ordered, so dependencies should be processed first
    const isVisible = evaluateFieldLogic(field.logic, { ...coreValues, ...additionalData });
    
    if (!isVisible) {
      continue;
    }

    const result = validateFieldValue(field, rawValue);
    if (result.error) {
      details.push(result.error);
      continue;
    }

    if (result.value !== null && result.value !== undefined) {
      customData[field.key] = result.value;
    }
  }

  if (details.length > 0) {
    throw new AppError('Datos de inscripcion invalidos', 400, 'VALIDATION_ERROR', details);
  }

  return {
    schema,
    coreValues: {
      full_name: String(coreValues.full_name || '').trim(),
      email: String(coreValues.email || '').trim(),
      phone: String(coreValues.phone || '').trim(),
      ticket_type: String(coreValues.ticket_type || '').trim(),
    },
    additionalData: customData,
  };
};

module.exports = {
  REGISTRATION_FIELD_TYPES,
  RESERVED_REGISTRATION_KEYS,
  DEFAULT_REGISTRATION_FORM_SCHEMA,
  normalizeRegistrationFormSchema,
  validateRegistrationSubmission,
};
