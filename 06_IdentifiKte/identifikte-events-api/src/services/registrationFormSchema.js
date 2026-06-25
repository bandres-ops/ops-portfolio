const crypto = require('crypto');
const { AppError } = require('../middleware/errorHandler');

// Types that produce actual form inputs
const INPUT_FIELD_TYPES = ['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number', 'file'];
// Display-only types (no data capture)
const DISPLAY_FIELD_TYPES = ['heading', 'paragraph'];
const REGISTRATION_FIELD_TYPES = [...INPUT_FIELD_TYPES, ...DISPLAY_FIELD_TYPES];
const RESERVED_REGISTRATION_KEYS = ['full_name', 'email', 'phone', 'ticket_type'];

const DEFAULT_SECTION = {
  id: 'section_default',
  title: 'Sección 1',
  description: '',
  navigation: { rules: [], default: 'submit' },
};

const DEFAULT_REGISTRATION_FORM_SCHEMA = {
  version: 2,
  title: 'Formulario de inscripcion',
  description: 'Datos requeridos para registrar a cada asistente.',
  submitLabel: 'Enviar inscripcion',
  // sections-based (v2 schema)
  sections: [
    {
      id: 'section_default',
      title: 'Información personal',
      description: '',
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
          locked: false,
          options: [],
          min: null, max: null, step: null, defaultValue: '',
          logic: null,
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
          locked: false,
          options: [],
          min: null, max: null, step: null, defaultValue: '',
          logic: null,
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
          locked: false,
          options: [],
          min: null, max: null, step: null, defaultValue: '',
          logic: null,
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
          locked: false,
          options: [],
          min: null, max: null, step: null, defaultValue: '',
          logic: null,
        },
      ],
      navigation: { rules: [], default: 'submit' },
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
      const price = option.price != null && !isNaN(Number(option.price)) ? Number(option.price) : null;

      if (!label || !value) return null;

      return {
        id: option.id || `${value}-${index}`,
        label,
        value,
        price,
      };
    })
    .filter(Boolean);
};

const normalizeField = (field, index) => {
  if (!isRecord(field)) return null;

  const type = String(field.type || '').trim();
  const isDisplay = DISPLAY_FIELD_TYPES.includes(type);

  // Display types (heading/paragraph) only need label
  if (isDisplay) {
    return {
      id: String(field.id || crypto.randomUUID()),
      key: String(field.key || `display_${index}`),
      label: String(field.label || '').trim() || (type === 'heading' ? 'Encabezado' : 'Párrafo'),
      type,
      required: false,
      placeholder: '',
      helpText: '',
      order: Number.isInteger(field.order) ? field.order : index,
      system: false,
      locked: false,
      options: [],
      min: null, max: null, step: null, defaultValue: '',
      logic: field.logic || null,
      richText: field.richText || null, // { fontFamily, fontSize, color, align }
    };
  }

  if (!INPUT_FIELD_TYPES.includes(type)) return null;

  const key = normalizeFieldKey(field.key);
  const label = String(field.label || '').trim();
  if (!key || !label) return null;

  return {
    id: String(field.id || crypto.randomUUID()),
    key,
    label,
    type,
    required: Boolean(field.required),
    placeholder: field.placeholder == null ? '' : String(field.placeholder),
    helpText: field.helpText == null ? '' : String(field.helpText),
    order: Number.isInteger(field.order) ? field.order : index,
    system: Boolean(field.system),
    locked: Boolean(field.locked),
    options: ['select', 'radio'].includes(type) ? normalizeFieldOptions(field.options) : [],
    min: field.min == null || field.min === '' ? null : Number(field.min),
    max: field.max == null || field.max === '' ? null : Number(field.max),
    step: field.step == null || field.step === '' ? null : Number(field.step),
    defaultValue: field.defaultValue ?? '',
    logic: field.logic || null,
    accept: type === 'file' ? (field.accept || 'image/*,.pdf') : undefined,
    price: field.price != null && !isNaN(Number(field.price)) ? Number(field.price) : null,
  };
};

const normalizeNavigation = (nav) => {
  if (!isRecord(nav)) return { rules: [], default: 'submit' };

  const rules = Array.isArray(nav.rules)
    ? nav.rules
        .filter(isRecord)
        .map((rule) => ({
          if: isRecord(rule.if) ? { field: String(rule.if.field || ''), equals: String(rule.if.equals || '') } : null,
          goTo: String(rule.goTo || ''),
        }))
        .filter((rule) => rule.if && rule.if.field && rule.goTo)
    : [];

  const defaultTarget = ['next', 'submit'].includes(nav.default) ? nav.default : 'submit';

  return { rules, default: defaultTarget };
};

// Normalize a v2 sections schema
const normalizeSectionedSchema = (input) => {
  const rawSections = Array.isArray(input.sections) ? input.sections : [];

  const sections = rawSections
    .filter(isRecord)
    .map((sec, si) => {
      const fields = Array.isArray(sec.fields)
        ? sec.fields.map((f, fi) => normalizeField(f, fi)).filter(Boolean)
        : [];

      return {
        id: String(sec.id || crypto.randomUUID()),
        title: String(sec.title || `Sección ${si + 1}`).trim(),
        description: String(sec.description || '').trim(),
        fields,
        navigation: normalizeNavigation(sec.navigation),
      };
    });

  if (sections.length === 0) {
    // Build a single section from the flat fields array for backwards compat
    const flatFields = Array.isArray(input.fields)
      ? input.fields.map((f, fi) => normalizeField(f, fi)).filter(Boolean)
      : DEFAULT_REGISTRATION_FORM_SCHEMA.sections[0].fields;

    sections.push({
      ...DEFAULT_SECTION,
      fields: flatFields.length > 0 ? flatFields : DEFAULT_REGISTRATION_FORM_SCHEMA.sections[0].fields,
    });
  }

  return {
    version: 2,
    title: input.title == null
      ? DEFAULT_REGISTRATION_FORM_SCHEMA.title
      : String(input.title).trim() || DEFAULT_REGISTRATION_FORM_SCHEMA.title,
    description: input.description == null
      ? DEFAULT_REGISTRATION_FORM_SCHEMA.description
      : String(input.description).trim(),
    submitLabel: input.submitLabel == null
      ? DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel
      : String(input.submitLabel).trim() || DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel,
    paymentInfo: input.paymentInfo == null ? '' : String(input.paymentInfo).trim(),
    sections,
  };
};

// Legacy flat schema normalizer (kept for backwards compatibility with controllers that call it)
const normalizeRegistrationFormSchema = (input) => {
  if (!isRecord(input)) {
    return JSON.parse(JSON.stringify(DEFAULT_REGISTRATION_FORM_SCHEMA));
  }

  const sectioned = normalizeSectionedSchema(input);

  // Flatten sections back to legacy fields[] format
  const allFields = sectioned.sections.flatMap((sec) => sec.fields).filter(Boolean);

  return {
    version: sectioned.version,
    title: sectioned.title,
    description: sectioned.description,
    submitLabel: sectioned.submitLabel,
    sections: sectioned.sections,
    fields: allFields, // backwards compat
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
  // Display fields are never validated
  if (DISPLAY_FIELD_TYPES.includes(field.type)) return { value: null };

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

  // file type: accept any string (URL or path) as valid
  if (field.type === 'file') {
    const value = String(rawValue).trim();
    return value ? { value } : { value: null };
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

const evaluateFieldLogic = (fieldLogic, currentData) => {
  if (!fieldLogic || !fieldLogic.showIf) return true;
  const { field, equals } = fieldLogic.showIf;
  if (!field) return true;
  const targetValue = currentData[field];
  return String(targetValue ?? '') === String(equals ?? '');
};

const evaluateSectionNavigation = (navigation, formData) => {
  if (!isRecord(navigation)) return 'next';

  for (const rule of (navigation.rules || [])) {
    if (!isRecord(rule.if)) continue;
    const { field, equals } = rule.if;
    if (!field) continue;
    const val = String(formData[field] ?? '');
    if (val === String(equals ?? '')) return rule.goTo;
  }

  return navigation.default || 'submit';
};

const validateRegistrationSubmission = (schemaInput, body) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const details = [];
  const additionalData = isRecord(body.additional_data) ? body.additional_data : {};

  // Collect all fields from all sections
  const allFields = schema.sections
    ? schema.sections.flatMap((sec) => sec.fields || [])
    : (schema.fields || []);

  // Build a combined data map for logic evaluation
  const combinedData = { ...body, ...additionalData };

  const coreValues = {};
  const customData = {};

  for (const field of allFields) {
    if (DISPLAY_FIELD_TYPES.includes(field.type)) continue;

    // Check if field is visible based on its logic
    const isVisible = evaluateFieldLogic(field.logic, combinedData);
    if (!isVisible) continue;

    const isCore = RESERVED_REGISTRATION_KEYS.includes(field.key);
    const rawValue = isCore
      ? (body[field.key] !== undefined ? body[field.key] : additionalData[field.key])
      : (additionalData[field.key] !== undefined ? additionalData[field.key] : body[field.key]);

    const result = validateFieldValue(field, rawValue);
    if (result.error) {
      details.push(result.error);
      continue;
    }

    if (result.value !== null && result.value !== undefined) {
      if (isCore) {
        coreValues[field.key] = result.value;
      } else {
        customData[field.key] = result.value;
      }
    }
  }

  if (details.length > 0) {
    throw new AppError('Datos de inscripcion invalidos', 400, 'VALIDATION_ERROR', details);
  }

  return {
    schema,
    coreValues: {
      full_name: String(coreValues.full_name || body.full_name || '').trim(),
      email: String(coreValues.email || body.email || '').trim(),
      phone: String(coreValues.phone || body.phone || '').trim(),
      ticket_type: String(coreValues.ticket_type || body.ticket_type || '').trim(),
    },
    additionalData: customData,
  };
};

const calculateRegistrationTotal = (schemaInput, body) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const additionalData = isRecord(body.additional_data) ? body.additional_data : {};
  const combinedData = { ...body, ...additionalData };
  let total = 0;

  const allFields = schema.sections
    ? schema.sections.flatMap((sec) => sec.fields || [])
    : (schema.fields || []);

  for (const field of allFields) {
    if (DISPLAY_FIELD_TYPES.includes(field.type)) continue;

    const isVisible = evaluateFieldLogic(field.logic, combinedData);
    if (!isVisible) continue;

    const isCore = RESERVED_REGISTRATION_KEYS.includes(field.key);
    const val = isCore ? combinedData[field.key] : additionalData[field.key];
    if (val == null || val === '') continue;

    if (field.type === 'checkbox' && parseBoolean(val)) {
      if (field.price) total += field.price;
    } else if (field.type === 'number') {
      if (field.price && !isNaN(Number(val))) {
        total += field.price * Number(val);
      }
    } else if (['select', 'radio'].includes(field.type)) {
      const option = field.options?.find(o => String(o.value) === String(val));
      if (option && option.price) {
        total += option.price;
      }
    }
  }
  return total;
};

module.exports = {
  REGISTRATION_FIELD_TYPES,
  INPUT_FIELD_TYPES,
  DISPLAY_FIELD_TYPES,
  RESERVED_REGISTRATION_KEYS,
  DEFAULT_REGISTRATION_FORM_SCHEMA,
  normalizeRegistrationFormSchema,
  normalizeSectionedSchema,
  validateRegistrationSubmission,
  evaluateFieldLogic,
  evaluateSectionNavigation,
  calculateRegistrationTotal,
};
