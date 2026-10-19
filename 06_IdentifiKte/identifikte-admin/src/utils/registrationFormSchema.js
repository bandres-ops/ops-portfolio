import { z } from 'zod';

export const INPUT_FIELD_TYPES = ['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number', 'file', 'password'];
export const DISPLAY_FIELD_TYPES = ['heading', 'paragraph'];
export const REGISTRATION_FIELD_TYPES = [...INPUT_FIELD_TYPES, ...DISPLAY_FIELD_TYPES];
export const RESERVED_REGISTRATION_KEYS = ['full_name', 'email', 'phone', 'ticket_type', 'password'];
// These are required by the public registration endpoint and cannot be removed.
export const REQUIRED_REGISTRATION_FIELD_KEYS = ['full_name', 'email', 'phone'];
export const PROTECTED_REGISTRATION_FIELD_KEYS = [...REQUIRED_REGISTRATION_FIELD_KEYS, 'password'];
export const canDeleteRegistrationField = (field) => !PROTECTED_REGISTRATION_FIELD_KEYS.includes(field?.key);

export const removeFieldFromSchema = (schema, sectionIndex, fieldIndex) => {
  const next = structuredClone(schema);
  const removedField = next?.sections?.[sectionIndex]?.fields?.[fieldIndex];
  if (!removedField || !canDeleteRegistrationField(removedField)) return schema;
  next.sections[sectionIndex].fields.splice(fieldIndex, 1);
  for (const section of next.sections) {
    section.navigation = {
      ...section.navigation,
      rules: (section.navigation?.rules || []).filter((rule) => rule?.if?.field !== removedField.key),
    };
    section.fields = section.fields.map((field) => (
      field.logic?.showIf?.field === removedField.key ? { ...field, logic: null } : field
    ));
  }
  return next;
};

export const DEFAULT_SECTION = {
  id: 'section_default',
  title: 'Sección 1',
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
      logic: null, richText: null,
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
      logic: null, richText: null,
    },
    {
      id: 'phone',
      key: 'phone',
      label: 'Teléfono',
      type: 'text',
      required: true,
      placeholder: '+54 11 1234 5678',
      helpText: '',
      order: 2,
      system: true,
      locked: false,
      options: [],
      min: null, max: null, step: null, defaultValue: '',
      logic: null, richText: null,
    },
    {
      id: 'ticket_type', key: 'ticket_type', label: 'Tipo de entrada', type: 'text',
      required: true, placeholder: 'General', helpText: '', order: 3,
      system: false, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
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
      required: true, placeholder: 'Contraseña', helpText: 'Esta contraseña te servirá para entrar a la App después. Mínimo 6 caracteres, incluyendo Mayúsculas, Números y Símbolos.', order: 9,
      system: false, locked: false, options: [], min: null, max: null, step: null, defaultValue: '', logic: null, richText: null,
    },
  ],
  navigation: { rules: [], default: 'submit' },
};

export const DEFAULT_REGISTRATION_FORM_SCHEMA = {
  version: 2,
  title: 'Formulario de inscripcion',
  description: '',
  submitLabel: 'Enviar inscripcion',
  sections: [{ ...DEFAULT_SECTION }],
};

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const normalizeFieldKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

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
      label: String(field.label || (type === 'heading' ? 'Encabezado' : type === 'payment_total' ? 'Resumen de Pago' : 'Párrafo')).trim(),
      type,
      required: false, placeholder: '', helpText: '',
      order: Number.isInteger(field.order) ? field.order : index,
      system: false, locked: false, options: [],
      min: null, max: null, step: null, defaultValue: '',
      logic: field.logic || null,
      richText: field.richText || null,
    };
  }

  const validType = INPUT_FIELD_TYPES.includes(type) ? type : 'text';
  const key = normalizeFieldKey(field.key) || `field_${index}`;

  return {
    id: String(field.id || crypto.randomUUID()),
    key,
    label: String(field.label || 'Campo').trim() || 'Campo',
    type: validType,
    required: Boolean(field.required),
    placeholder: String(field.placeholder || ''),
    helpText: String(field.helpText || ''),
    order: Number.isInteger(field.order) ? field.order : index,
    system: Boolean(field.system),
    locked: Boolean(field.locked),
    options: ['select', 'radio'].includes(validType) ? normalizeFieldOptions(field.options) : [],
    min: field.min == null || field.min === '' ? null : Number(field.min),
    max: field.max == null || field.max === '' ? null : Number(field.max),
    step: field.step == null || field.step === '' ? null : Number(field.step),
    defaultValue: field.defaultValue ?? '',
    logic: field.logic || null,
    richText: field.richText || null,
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

/**
 * Normalize any schema (v1 flat or v2 sectioned) to v2 sectioned schema.
 */
export const normalizeSectionedSchema = (input) => {
  if (!isRecord(input)) return structuredClone(DEFAULT_REGISTRATION_FORM_SCHEMA);

  const version = Number(input.version) || 1;

  // v2 or has sections array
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
        sections[0].fields.push(...structuredClone(missingSystemFields));
      }
    }

    return {
      version: 2,
      title: String(input.title || DEFAULT_REGISTRATION_FORM_SCHEMA.title).trim(),
      description: String(input.description || '').trim(),
      submitLabel: String(input.submitLabel || DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel).trim(),
      paymentInfo: input.paymentInfo == null ? '' : String(input.paymentInfo).trim(),
      sections: sections.length > 0 ? sections : [structuredClone(DEFAULT_SECTION)],
    };
  }

  // v1 flat: wrap in a single section
  const flatFields = Array.isArray(input.fields)
    ? input.fields.map((f, fi) => normalizeFieldObject(f, fi)).filter(Boolean).sort((a, b) => (a.order || 0) - (b.order || 0))
    : structuredClone(DEFAULT_SECTION.fields);

  const allExistingKeys = new Set(flatFields.map(f => f.key));
  const missingSystemFields = DEFAULT_SECTION.fields.filter(f => REQUIRED_REGISTRATION_FIELD_KEYS.includes(f.key) && !allExistingKeys.has(f.key));
  if (missingSystemFields.length > 0) {
    flatFields.push(...structuredClone(missingSystemFields));
  }

  return {
    version: 2,
    title: String(input.title || DEFAULT_REGISTRATION_FORM_SCHEMA.title).trim(),
    description: String(input.description || '').trim(),
    submitLabel: String(input.submitLabel || DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel).trim(),
    paymentInfo: input.paymentInfo == null ? '' : String(input.paymentInfo).trim(),
    sections: [
      {
        ...structuredClone(DEFAULT_SECTION),
        fields: flatFields.length > 0 ? flatFields : structuredClone(DEFAULT_SECTION.fields),
      },
    ],
  };
};

/** Backwards-compat: return flat schema with sections inside */
export const normalizeRegistrationFormSchema = (input) => {
  const sectioned = normalizeSectionedSchema(input);
  const allFields = sectioned.sections.flatMap((sec) => sec.fields).filter(Boolean);
  return { ...sectioned, fields: allFields };
};

/** Get all input-type fields across all sections */
export const getAllInputFields = (schema) => {
  const sectioned = normalizeSectionedSchema(schema);
  return sectioned.sections
    .flatMap((sec) => sec.fields)
    .filter((f) => INPUT_FIELD_TYPES.includes(f.type));
};

export const evaluateFieldLogic = (fieldLogic, currentData) => {
  if (!fieldLogic || !fieldLogic.showIf) return true;
  const { field, equals } = fieldLogic.showIf;
  if (!field) return true;
  return String(currentData[field] ?? '') === String(equals ?? '');
};

export const evaluateSectionNavigation = (navigation, formData) => {
  if (!isRecord(navigation)) return 'next';
  for (const rule of (navigation.rules || [])) {
    if (!isRecord(rule.if)) continue;
    const { field, equals } = rule.if;
    if (!field) continue;
    if (String(formData[field] ?? '') === String(equals ?? '')) return rule.goTo;
  }
  return navigation.default || 'submit';
};

export const buildInitialRegistrationValues = (schemaInput) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  return schema.fields.reduce((acc, field) => {
    if (INPUT_FIELD_TYPES.includes(field.type)) {
      acc[field.key] = field.type === 'checkbox' ? false : '';
    }
    return acc;
  }, {});
};

export const buildRegistrationFormValidationSchema = (schemaInput) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const inputFields = schema.fields.filter((f) => INPUT_FIELD_TYPES.includes(f.type));
  const shape = Object.fromEntries(inputFields.map((field) => [field.key, z.any().optional()]));

  const validateField = (field, value, ctx) => {
    const isEmpty =
      value == null ||
      (typeof value === 'string' && value.trim() === '') ||
      (Array.isArray(value) && value.length === 0);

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
    if (field.type === 'file') return String(value).trim();

    if (field.type === 'number') {
      const numeric = typeof value === 'number' ? value : Number(String(value).trim());
      if (!Number.isFinite(numeric)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} debe ser un numero valido` });
        return value;
      }
      if (field.min != null && numeric < field.min) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} debe ser mayor o igual a ${field.min}` });
      }
      if (field.max != null && numeric > field.max) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field.key], message: `${field.label} debe ser menor o igual a ${field.max}` });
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

export const splitRegistrationPayload = (schemaInput, formData) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const payload = {
    full_name: String(formData.full_name || '').trim(),
    email: String(formData.email || '').trim().toLowerCase(),
    phone: String(formData.phone || '').trim(),
    ticket_type: String(formData.ticket_type || '').trim(),
    additional_data: {},
  };

  for (const field of schema.fields) {
    if (!INPUT_FIELD_TYPES.includes(field.type)) continue;
    if (['full_name', 'email', 'phone', 'ticket_type'].includes(field.key)) continue;
    const value = formData[field.key];
    if (value === undefined || value === null || value === '') continue;
    
    // Ignore empty objects for file fields (caused by localStorage draft serialization)
    if (field.type === 'file' && typeof value === 'object' && !(value instanceof File) && Object.keys(value).length === 0) {
      continue;
    }

    payload.additional_data[field.key] = value;
  }

  return payload;
};

export const createFieldTemplate = (type = 'text', order = 0) => {
  const isDisplay = DISPLAY_FIELD_TYPES.includes(type);

  if (isDisplay) {
    return {
      id: crypto.randomUUID(),
      key: `display_${order + 1}`,
      label: type === 'heading' ? 'Nuevo encabezado' : type === 'payment_total' ? 'Resumen de Pago' : 'Nuevo párrafo',
      type,
      required: false, placeholder: '', helpText: '',
      order, system: false, locked: false, options: [],
      min: null, max: null, step: null, defaultValue: '',
      logic: null,
      richText: { fontFamily: 'inherit', fontSize: type === 'heading' ? '24px' : '16px', color: '#1e293b', align: 'left', bold: type === 'heading' },
    };
  }

  const keySuffix = `${type}_${crypto.randomUUID().split('-')[0]}`.toLowerCase();
  const base = {
    id: crypto.randomUUID(),
    key: keySuffix,
    label: 'Nuevo campo',
    type,
    required: false, placeholder: '', helpText: '',
    order, system: false, locked: false, options: [],
    min: null, max: null, step: null, defaultValue: type === 'checkbox' ? false : '',
    logic: null, richText: null,
  };

  if (type === 'select' || type === 'radio') {
    base.options = [
      { id: crypto.randomUUID(), label: 'Opción 1', value: 'opcion_1' },
      { id: crypto.randomUUID(), label: 'Opción 2', value: 'opcion_2' },
    ];
  }

  if (type === 'file') {
    base.accept = 'image/*,.pdf';
  }

  return base;
};

export const createSectionTemplate = (order = 0) => ({
  id: crypto.randomUUID(),
  title: `Sección ${order + 1}`,
  description: '',
  fields: [],
  navigation: { rules: [], default: order === 0 ? 'next' : 'submit' },
});

export const parseOptionsText = (value) =>
  String(value || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const parts = line.split('|').map((part) => part.trim());
      let label = parts[0];
      let price = null;
      let optionValue = null;
      let limit = null;

      if (parts.length >= 4) {
        // value|label|price|limit
        optionValue = parts[0];
        label = parts[1];
        price = !isNaN(Number(parts[2])) ? Number(parts[2]) : null;
        limit = !isNaN(Number(parts[3])) && Number(parts[3]) >= 0 ? parseInt(Number(parts[3])) : null;
      } else if (parts.length === 3) {
        // Could be value|label|price OR label|price|limit
        if (isNaN(Number(parts[1]))) {
          // If middle part is not a number, it's value|label|price
          optionValue = parts[0];
          label = parts[1];
          price = !isNaN(Number(parts[2])) ? Number(parts[2]) : null;
        } else {
          // If middle part IS a number, it's label|price|limit
          optionValue = normalizeFieldKey(parts[0]);
          label = parts[0];
          price = !isNaN(Number(parts[1])) ? Number(parts[1]) : null;
          limit = !isNaN(Number(parts[2])) && Number(parts[2]) >= 0 ? parseInt(Number(parts[2])) : null;
        }
      } else if (parts.length === 2) {
        if (!isNaN(Number(parts[1]))) {
          price = Number(parts[1]);
        } else {
          optionValue = parts[0];
          label = parts[1];
        }
      }

      if (!label) return null;
      optionValue = optionValue || normalizeFieldKey(label) || `option_${index}`;
      return { id: `${optionValue}-${index}`, label, value: optionValue, price, limit };
    })
    .filter(Boolean);

export const stringifyOptionsText = (options = []) =>
  options.map((option) => {
    const priceStr = option.price != null ? `|${option.price}` : '';
    const limitStr = option.limit != null ? `|${option.limit}` : '';
    // Show old format only if the value differs from a normalized version of label,
    // otherwise hide it to keep it simple for the user.
    const normalizedLabel = normalizeFieldKey(option.label) || option.label;
    if (option.value && option.value !== normalizedLabel && option.value !== `option_${options.indexOf(option)}`) {
      return `${option.value}|${option.label}${priceStr}${limitStr}`;
    }
    return `${option.label}${priceStr}${limitStr}`;
  }).join('\n');

export const calculateTotal = (schema, formData) => {
  let total = 0;
  const allFields = schema.sections
    ? schema.sections.flatMap((sec) => sec.fields || [])
    : (schema.fields || []);

  for (const field of allFields) {
    if (DISPLAY_FIELD_TYPES.includes(field.type)) continue;

    const isVisible = evaluateFieldLogic(field.logic, formData);
    if (!isVisible) continue;

    const val = formData[field.key];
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

export const getFieldKindLabel = (type) =>
  ({
    text: 'Texto corto',
    textarea: 'Texto largo',
    select: 'Lista desplegable',
    checkbox: 'Casilla de verificación',
    radio: 'Opción múltiple',
    date: 'Fecha',
    number: 'Número',
    file: 'Subir archivo',
    heading: 'Título/Encabezado',
    paragraph: 'Párrafo de texto',
  })[type] || type;

export const getFieldIcon = (type) =>
  ({
    text: '✏️',
    textarea: '📝',
    select: '▼',
    checkbox: '☑️',
    radio: '🔘',
    date: '📅',
    number: '🔢',
    file: '📎',
    heading: 'T',
    paragraph: '¶',
  })[type] || '?';
