import { z } from 'zod';

export const REGISTRATION_FIELD_TYPES = ['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number'];
export const RESERVED_REGISTRATION_KEYS = ['full_name', 'email', 'phone', 'ticket_type'];

export const DEFAULT_REGISTRATION_FORM_SCHEMA = {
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

export const normalizeFieldKey = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');

export const normalizeRegistrationFormSchema = (input) => {
  if (!isRecord(input)) {
    return structuredClone(DEFAULT_REGISTRATION_FORM_SCHEMA);
  }

  const incomingFields = Array.isArray(input.fields) ? input.fields : [];
  const systemByKey = new Map(DEFAULT_REGISTRATION_FORM_SCHEMA.fields.map((field) => [field.key, field]));

  const fields = incomingFields
    .filter(isRecord)
    .map((field, index) => {
      const key = normalizeFieldKey(field.key);
      const type = REGISTRATION_FIELD_TYPES.includes(field.type) ? field.type : 'text';
      const base = systemByKey.get(key);

      const normalized = {
        id: String(field.id || base?.id || crypto.randomUUID()),
        key: base?.key || key,
        label: String(field.label || base?.label || 'Campo').trim() || 'Campo',
        type: base?.type || type,
        required: Boolean(field.required ?? base?.required ?? false),
        placeholder: field.placeholder == null ? base?.placeholder || '' : String(field.placeholder),
        helpText: field.helpText == null ? base?.helpText || '' : String(field.helpText),
        order: Number.isInteger(field.order) ? field.order : index,
        system: Boolean(field.system ?? base?.system ?? false),
        locked: Boolean(field.locked ?? base?.locked ?? false),
        options: Array.isArray(field.options) ? field.options : [],
        min: field.min == null || field.min === '' ? null : Number(field.min),
        max: field.max == null || field.max === '' ? null : Number(field.max),
        step: field.step == null || field.step === '' ? null : Number(field.step),
        defaultValue: field.defaultValue ?? '',
        logic: field.logic || null,
      };

      if (!['select', 'radio'].includes(normalized.type)) {
        normalized.options = [];
      }

      if (base) {
        normalized.system = true;
        normalized.locked = true;
        normalized.type = base.type;
        normalized.key = base.key;
      }

      return normalized;
    });

  const byKey = new Map();
  for (const field of fields) {
    if (!byKey.has(field.key)) {
      byKey.set(field.key, field);
    }
  }

  const merged = DEFAULT_REGISTRATION_FORM_SCHEMA.fields.map((field, index) => {
    const current = byKey.get(field.key);
    return current
      ? { ...field, ...current, id: field.id, key: field.key, type: field.type, system: true, locked: true, order: index }
      : { ...field, order: index };
  });

  const customFields = fields.filter((field) => !RESERVED_REGISTRATION_KEYS.includes(field.key));

  return {
    version: Number.isInteger(input.version) && input.version > 0 ? input.version : 1,
    title: String(input.title || DEFAULT_REGISTRATION_FORM_SCHEMA.title).trim() || DEFAULT_REGISTRATION_FORM_SCHEMA.title,
    description:
      input.description == null
        ? DEFAULT_REGISTRATION_FORM_SCHEMA.description
        : String(input.description).trim(),
    submitLabel:
      String(input.submitLabel || DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel).trim() ||
      DEFAULT_REGISTRATION_FORM_SCHEMA.submitLabel,
    fields: [...merged, ...customFields]
      .sort((left, right) => Number(left.order || 0) - Number(right.order || 0))
      .map((field, index) => ({
        ...field,
        order: index,
        options: Array.isArray(field.options) ? field.options : [],
      })),
  };
};

export const buildInitialRegistrationValues = (schemaInput) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  return schema.fields.reduce((acc, field) => {
    if (field.type === 'checkbox') {
      acc[field.key] = false;
    } else {
      acc[field.key] = '';
    }
    return acc;
  }, {});
};

export const buildRegistrationFormValidationSchema = (schemaInput) => {
  const schema = normalizeRegistrationFormSchema(schemaInput);
  const shape = Object.fromEntries(schema.fields.map((field) => [field.key, z.any().optional()]));

  const validateField = (field, value, ctx) => {
    const isEmpty =
      value == null ||
      (typeof value === 'string' && value.trim() === '') ||
      (Array.isArray(value) && value.length === 0);

    if (isEmpty) {
      if (field.required) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} es obligatorio`,
        });
      }
      return field.type === 'checkbox' ? false : '';
    }

    if (field.type === 'checkbox') {
      return Boolean(value);
    }

    if (field.type === 'number') {
      const numeric = typeof value === 'number' ? value : Number(String(value).trim());
      if (!Number.isFinite(numeric)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} debe ser un numero valido`,
        });
        return value;
      }

      if (field.min != null && numeric < field.min) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} debe ser mayor o igual a ${field.min}`,
        });
      }

      if (field.max != null && numeric > field.max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} debe ser menor o igual a ${field.max}`,
        });
      }

      return numeric;
    }

    const textValue = String(value).trim();

    if ((field.type === 'select' || field.type === 'radio') && Array.isArray(field.options) && field.options.length > 0) {
      const allowedValues = new Set(field.options.map((option) => option.value));
      if (!allowedValues.has(textValue)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [field.key],
          message: `${field.label} tiene una opcion invalida`,
        });
      }
    }

    return textValue;
  };

  return z.object(shape).strict().superRefine((data, ctx) => {
    for (const field of schema.fields) {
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
    if (RESERVED_REGISTRATION_KEYS.includes(field.key)) {
      continue;
    }

    const value = formData[field.key];
    if (value === undefined || value === null || value === '') {
      continue;
    }

    payload.additional_data[field.key] = value;
  }

  return payload;
};

export const createFieldTemplate = (type = 'text', order = 0) => {
  const keySuffix = `${type}_${order + 1}`.toLowerCase();
  const base = {
    id: crypto.randomUUID(),
    key: keySuffix,
    label: 'Nuevo campo',
    type,
    required: false,
    placeholder: '',
    helpText: '',
    order,
    system: false,
    locked: false,
    options: [],
    min: null,
    max: null,
    step: null,
    defaultValue: type === 'checkbox' ? false : '',
  };

  if (type === 'select' || type === 'radio') {
    base.options = [
      { id: crypto.randomUUID(), label: 'Opcion 1', value: 'opcion_1' },
      { id: crypto.randomUUID(), label: 'Opcion 2', value: 'opcion_2' },
    ];
  }

  return base;
};

export const parseOptionsText = (value) =>
  String(value || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [valuePart, labelPart] = line.split('|').map((part) => part.trim());
      const label = labelPart || valuePart;
      const optionValue = valuePart || labelPart;
      if (!label || !optionValue) return null;
      return {
        id: `${optionValue}-${index}`,
        label,
        value: normalizeFieldKey(optionValue) || optionValue,
      };
    })
    .filter(Boolean);

export const stringifyOptionsText = (options = []) =>
  options.map((option) => `${option.value}|${option.label}`).join('\n');

export const getFieldKindLabel = (type) =>
  ({
    text: 'Texto corto',
    textarea: 'Texto largo',
    select: 'Lista',
    checkbox: 'Checkbox',
    radio: 'Radio',
    date: 'Fecha',
    number: 'Numero',
    file: 'Archivo',
  })[type] || type;

export const evaluateFieldLogic = (fieldLogic, currentData) => {
  if (!fieldLogic || !fieldLogic.showIf) return true;
  const { field, equals } = fieldLogic.showIf;
  if (!field) return true;
  const targetValue = currentData[field];
  return targetValue === equals;
};
