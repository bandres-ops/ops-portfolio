const crypto = require('crypto');
const { z } = require('zod');
const { AppError } = require('../middleware/errorHandler');

const INPUT_FIELD_TYPES = ['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number', 'file', 'password'];
const DISPLAY_FIELD_TYPES = ['heading', 'paragraph'];
const REGISTRATION_FIELD_TYPES = [...INPUT_FIELD_TYPES, ...DISPLAY_FIELD_TYPES];
const RESERVED_REGISTRATION_KEYS = ['full_name', 'email', 'phone', 'document_number', 'ticket_type', 'password'];
const REQUIRED_REGISTRATION_FIELD_KEYS = ['full_name', 'email', 'phone'];

const DEFAULT_SECTION = {
  id: 'section_default',
  title: 'Sección 1',
  description: '',
  fields: [
    {
      id: 'full_name', key: 'full_name', label: 'Nombre completo', type: 'text',
      required: true, placeholder: 'Tu nombre y apellido', helpText: '', order: 0,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'email', key: 'email', label: 'Email', type: 'text',
      required: true, placeholder: 'tu@email.com', helpText: '', order: 1,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'phone', key: 'phone', label: 'Teléfono', type: 'text',
      required: true, placeholder: '+54 11 1234 5678', helpText: '', order: 2,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'ticket_type', key: 'ticket_type', label: 'Tipo de entrada', type: 'text',
      required: true, placeholder: 'General', helpText: '', order: 3,
      system: false, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'document_number', key: 'document_number', label: 'Documento / DNI', type: 'text',
      required: true, placeholder: 'Tu número de documento', helpText: '', order: 4,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'emergency_contact_name', key: 'emergency_contact_name', label: 'Nombre de contacto de emergencia', type: 'text',
      required: true, placeholder: 'Ej: María Pérez', helpText: '', order: 4,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'emergency_contact_phone', key: 'emergency_contact_phone', label: 'Teléfono de contacto de emergencia', type: 'text',
      required: true, placeholder: 'Ej: +54 9 11 1234 5678', helpText: '', order: 5,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'medical_allergies', key: 'medical_allergies', label: 'Alergias conocidas', type: 'text',
      required: true, placeholder: 'Ninguna / Penicilina, Polen...', helpText: '', order: 6,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'medical_medication', key: 'medical_medication', label: 'Medicación actual', type: 'text',
      required: true, placeholder: 'Ninguna / Nombre del medicamento', helpText: '', order: 7,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'medical_condition', key: 'medical_condition', label: 'Condición médica relevante', type: 'text',
      required: true, placeholder: 'Diabetes, asma, epilepsia, etc. o \'Ninguna\'', helpText: '', order: 8,
      system: true, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
    {
      id: 'password', key: 'password', label: 'Contraseña para la app', type: 'password',
      required: true, placeholder: 'Contraseña', helpText: 'Mínimo 9 caracteres, incluyendo Mayúsculas, Números y Símbolos.', order: 10,
      system: false, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
  ],
  navigation: { rules: [], default: 'submit' },
};

const DEFAULT_REGISTRATION_FORM_SCHEMA = {
  version: 2,
  title: 'Formulario de inscripcion',
  description: '',
  submitLabel: 'Enviar inscripcion',
  sections: [{ ...DEFAULT_SECTION }],
};

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const normalizeFieldKey = (value) =>
  String(value || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');

const normalizeFieldOptions = (options = []) => {
  if (!Array.isArray(options)) return [];
  return options
    .map((opt, i) => {
      if (!isRecord(opt)) return null;
      const label = String(opt.label ?? opt.value ?? '').trim();
      const value = String(opt.value ?? opt.label ?? '').trim();
      const price = opt.price != null && !isNaN(Number(opt.price)) ? Number(opt.price) : null;
      const limit = opt.limit != null && !isNaN(Number(opt.limit)) && Number(opt.limit) >= 0 ? parseInt(Number(opt.limit)) : null;
      if (!label || !value) return null;
      return { id: opt.id || `${value}-${i}`, label, value, price, limit };
    })
    .filter(Boolean);
};

const normalizeFieldObject = (field, index) => {
  if (!isRecord(field)) return null;
  const type = String(field.type || 'text').trim();

  if (DISPLAY_FIELD_TYPES.includes(type)) {
    return {
      id: String(field.id || crypto.randomUUID()),
      key: String(field.key || `display_${index}`),
      label: String(field.label || (type === 'heading' ? 'Encabezado' : 'Párrafo')).trim(),
      type, required: false, placeholder: '', helpText: '',
      order: Number.isInteger(field.order) ? field.order : index,
      system: false, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: field.logic || null, richText: field.richText || null,
    };
  }

  const validType = INPUT_FIELD_TYPES.includes(type) ? type : 'text';
  const key = normalizeFieldKey(field.key) || `field_${index}`;

  const isStrictCore = ['full_name', 'email', 'phone', 'document_number', 'emergency_contact_name', 'emergency_contact_phone', 'medical_allergies', 'medical_medication', 'medical_condition'].includes(key);
  const isSystem = isStrictCore ? true : (RESERVED_REGISTRATION_KEYS.includes(key) ? false : Boolean(field.system));

  return {
    id: String(field.id || crypto.randomUUID()),
    key, label: String(field.label || 'Campo').trim() || 'Campo', type: validType,
    required: Boolean(field.required), placeholder: String(field.placeholder || ''), helpText: String(field.helpText || ''),
    order: Number.isInteger(field.order) ? field.order : index, system: isSystem, locked: Boolean(field.locked),
    options: ['select', 'radio'].includes(validType) ? normalizeFieldOptions(field.options) : [],
    min: field.min == null || field.min === '' ? null : Number(field.min),
    max: field.max == null || field.max === '' ? null : Number(field.max),
    step: field.step == null || field.step === '' ? null : Number(field.step),
    defaultValue: field.defaultValue ?? '', logic: field.logic || null, richText: field.richText || null,
    accept: validType === 'file' ? (field.accept || 'image/*,.pdf') : undefined,
    price: field.price != null && !isNaN(Number(field.price)) ? Number(field.price) : null,
    limit: field.limit != null && !isNaN(Number(field.limit)) && Number(field.limit) >= 0 ? parseInt(Number(field.limit)) : null,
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
        .filter((r) => r.if && r.if.field && r.goTo)
    : [];
  return { rules, default: ['next', 'submit'].includes(nav.default) ? nav.default : 'submit' };
};

const normalizeSectionedSchema = (input) => {
  if (!isRecord(input)) return JSON.parse(JSON.stringify(DEFAULT_REGISTRATION_FORM_SCHEMA));

  if (Array.isArray(input.sections) && input.sections.length > 0) {
    const sections = input.sections
      .filter(isRecord)
      .map((sec, si) => ({
        id: String(sec.id || crypto.randomUUID()),
        title: String(sec.title || `Sección ${si + 1}`).trim(),
        description: String(sec.description || '').trim(),
        fields: Array.isArray(sec.fields)
          ? sec.fields.map((f, fi) => normalizeFieldObject(f, fi)).filter(Boolean).sort((a, b) => (a.order || 0) - (b.order || 0))
          : [],
        navigation: normalizeNavigation(sec.navigation),
      }));

    if (sections.length > 0) {
      const allExistingKeys = new Set(sections.flatMap(s => s.fields).map(f => f.key));
      const missingSystemFields = DEFAULT_SECTION.fields.filter(f => REQUIRED_REGISTRATION_FIELD_KEYS.includes(f.key) && !allExistingKeys.has(f.key));
      if (missingSystemFields.length > 0) {
        sections[0].fields.push(...JSON.parse(JSON.stringify(missingSystemFields)));
      }
    }

    return {
      version: 2,
      title: String(input.title || DEFAULT_REGISTRATION_FORM_SCHEMA.title).trim(),
      description: String(input.description || '').trim(),
      submitLabel: String(input.submitLabel || DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel).trim(),
      paymentInfo: input.paymentInfo == null ? '' : String(input.paymentInfo).trim(),
      sections: sections.length > 0 ? sections : [JSON.parse(JSON.stringify(DEFAULT_SECTION))],
    };
  }

  const flatFields = Array.isArray(input.fields)
    ? input.fields.map((f, fi) => normalizeFieldObject(f, fi)).filter(Boolean).sort((a, b) => (a.order || 0) - (b.order || 0))
    : JSON.parse(JSON.stringify(DEFAULT_SECTION.fields));

  const allExistingKeys = new Set(flatFields.map(f => f.key));
  const missingSystemFields = DEFAULT_SECTION.fields.filter(f => REQUIRED_REGISTRATION_FIELD_KEYS.includes(f.key) && !allExistingKeys.has(f.key));
  if (missingSystemFields.length > 0) {
    flatFields.push(...JSON.parse(JSON.stringify(missingSystemFields)));
  }

  return {
    version: 2,
    title: String(input.title || DEFAULT_REGISTRATION_FORM_SCHEMA.title).trim(),
    description: String(input.description || '').trim(),
    submitLabel: String(input.submitLabel || DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel).trim(),
    paymentInfo: input.paymentInfo == null ? '' : String(input.paymentInfo).trim(),
    sections: [
      {
        ...JSON.parse(JSON.stringify(DEFAULT_SECTION)),
        fields: flatFields.length > 0 ? flatFields : JSON.parse(JSON.stringify(DEFAULT_SECTION.fields)),
      },
    ],
  };
};

const normalizeRegistrationFormSchema = (input) => {
  const sectioned = normalizeSectionedSchema(input);
  const allFields = sectioned.sections.flatMap((sec) => sec.fields).filter(Boolean);
  return { ...sectioned, fields: allFields };
};

const evaluateFieldLogic = (fieldLogic, currentData) => {
  if (!fieldLogic || !fieldLogic.showIf) return true;
  const { field, equals } = fieldLogic.showIf;
  if (!field) return true;
  return String(currentData[field] ?? '') === String(equals ?? '');
};

const evaluateSectionNavigation = (navigation, formData) => {
  if (!isRecord(navigation)) return 'next';
  for (const rule of (navigation.rules || [])) {
    if (!isRecord(rule.if)) continue;
    const { field, equals } = rule.if;
    if (!field) continue;
    if (String(formData[field] ?? '') === String(equals ?? '')) return rule.goTo;
  }
  return navigation.default || 'submit';
};

const buildRegistrationFormValidationSchema = (schemaInput) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const inputFields = schema.fields.filter((f) => INPUT_FIELD_TYPES.includes(f.type));
  const shape = Object.fromEntries(inputFields.map((field) => [field.key, z.any().optional()]));

  const validateField = (field, value, ctx) => {
    const isEmpty = value == null || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0);

    if (isEmpty) {
      if (field.required) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} es obligatorio` });
      }
      return field.type === 'checkbox' ? false : '';
    }

    if (field.type === 'checkbox') {
      if (value === 'false' || value === false || value === 0) return false;
      return true;
    }
    
    if (field.type === 'file') {
      if (typeof value === 'object' && Object.keys(value).length === 0) {
        if (field.required) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} es obligatorio` });
        }
        return '';
      }
      return String(value).trim();
    }

    if (field.type === 'number') {
      if (typeof value === 'object') {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} debe ser un numero valido` });
        return value;
      }
      
      const strVal = String(value).trim();
      // Block scientific notation and anomalous formats (e.g. "1e50", "0x10", "-Infinity")
      if (!/^-?\d+(\.\d+)?$/.test(strVal)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} tiene un formato numerico invalido` });
        return value;
      }

      let numeric = Number(strVal);
      
      // SECURITY FIX: If the field affects the total price, ensure it is an integer and cannot be negative.
      if (field.price) {
        if (!Number.isInteger(numeric)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} debe ser un numero entero` });
          return value;
        }
        const effectiveMin = Math.max(field.min ?? 0, 0);
        if (numeric < effectiveMin) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} debe ser mayor o igual a ${effectiveMin}` });
        }
      } else {
        if (field.min != null && numeric < field.min) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} debe ser mayor o igual a ${field.min}` });
        }
      }

      // SECURITY FIX: Absolute system max cap to prevent overflows, unless explicitly set lower
      // Increased to 1 billion to allow large IDs (like DNI in Argentina)
      const SYSTEM_MAX = 1000000000;
      const effectiveMax = field.max != null ? Math.min(field.max, SYSTEM_MAX) : SYSTEM_MAX;
      if (numeric > effectiveMax) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} excede el valor maximo permitido` });
      }

      return numeric;
    }

    const textValue = String(value).trim();
    if ((field.type === 'select' || field.type === 'radio') && Array.isArray(field.options) && field.options.length > 0) {
      const allowed = new Set(field.options.map((o) => o.value));
      if (!allowed.has(textValue)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} tiene una opcion invalida` });
      }
    }
    return textValue;
  };

  return z.object(shape).superRefine((data, ctx) => {
    for (const field of inputFields) {
      if (!evaluateFieldLogic(field.logic, data)) continue;
      validateField(field, data[field.key], ctx);
    }
  });
};

const validateRegistrationSubmission = (schemaInput, body) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const additionalDataBody = isRecord(body.additional_data) ? body.additional_data : {};
  const combinedData = { ...body, ...additionalDataBody };
  
  const zodSchema = buildRegistrationFormValidationSchema(schema);
  const result = zodSchema.safeParse(combinedData);
  
  if (!result.success) {
    const details = result.error.issues.map(issue => ({
      path: issue.path,
      message: issue.message,
      code: issue.code
    }));
    throw new AppError('Datos de inscripcion invalidos', 400, 'VALIDATION_ERROR', details);
  }

  const validData = result.data;
  const coreValues = {};
  const customData = {};

  for (const field of schema.fields) {
    if (DISPLAY_FIELD_TYPES.includes(field.type)) continue;
    if (!evaluateFieldLogic(field.logic, validData)) continue;

    const isCore = RESERVED_REGISTRATION_KEYS.includes(field.key);
    let val = validData[field.key];
    
    // Convert boolean back to parsed boolean for consistency
    if (field.type === 'checkbox') {
        val = val === true || val === 'true' || val === 'on' || val === 1;
    } else if (field.type === 'number') {
        val = Number(val);
    }
    
    if (val !== undefined && val !== null && val !== '') {
      if (isCore) {
        coreValues[field.key] = val;
      } else {
        customData[field.key] = val;
      }
    }
  }

  return {
    schema,
    coreValues: {
      full_name: String(coreValues.full_name || body.full_name || '').trim(),
      email: String(coreValues.email || body.email || '').trim().toLowerCase(),
      phone: String(coreValues.phone || body.phone || '').trim(),
      ticket_type: String(coreValues.ticket_type || body.ticket_type || '').trim(),
    },
    // The registrations table stores dynamic form answers in additional_data.
    // document_number is a validated core field, but has no dedicated column,
    // so it must be retained here before the registration is inserted.
    additionalData: {
      ...customData,
      ...(coreValues.document_number ? { document_number: String(coreValues.document_number).trim() } : {}),
    },
  };
};

const makePublicRegistrationAccountNeutral = (schemaInput) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const neutralize = (field) => field.key === 'password' ? { ...field, required: false } : field;
  return {
    ...schema,
    fields: schema.fields.map(neutralize),
    sections: schema.sections.map((section) => ({
      ...section,
      fields: section.fields.map(neutralize),
    })),
  };
};

const calculateRegistrationTotal = (schemaInput, body) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const additionalData = isRecord(body.additional_data) ? body.additional_data : {};
  const combinedData = { ...body, ...additionalData };
  let total = 0;

  for (const field of schema.fields) {
    if (DISPLAY_FIELD_TYPES.includes(field.type)) continue;

    const isVisible = evaluateFieldLogic(field.logic, combinedData);
    if (!isVisible) continue;

    const val = combinedData[field.key];
    if (val == null || val === '') continue;

    if (field.type === 'checkbox' && (val === true || val === 'true' || val === 'on' || val === 1)) {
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

const projectSchemaByMode = (schema, mode) => {
  if (!mode || mode === 'custom') {
    return schema;
  }

  const normalized = normalizeRegistrationFormSchema(schema);
  
  let allowedKeys = [];
  if (mode === 'quick') {
    allowedKeys = ['full_name', 'email', 'document_number'];
  } else if (mode === 'basic') {
    allowedKeys = ['full_name', 'email', 'document_number', 'phone'];
  }

  // Create a minimal schema matching the allowed keys
  const newFields = DEFAULT_SECTION.fields
    .filter(f => allowedKeys.includes(f.key))
    .map(f => ({ ...f, required: true })); // Force them to be required in these modes
  
  return {
    ...normalized,
    sections: [
      {
        ...DEFAULT_SECTION,
        fields: newFields,
      }
    ],
    fields: newFields
  };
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
  buildRegistrationFormValidationSchema,
  makePublicRegistrationAccountNeutral,
  projectSchemaByMode,
};
