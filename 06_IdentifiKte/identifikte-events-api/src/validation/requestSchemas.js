const { z } = require('zod');

const uuidSchema = z.string().uuid({ message: 'Debe ser un UUID válido' });
const objectSchema = z.record(z.unknown());
const registrationFieldTypes = ['text', 'textarea', 'select', 'checkbox', 'radio', 'date', 'number', 'file', 'heading', 'paragraph', 'payment_total', 'password'];
const registrationFieldKeySchema = z.string().trim().min(1, 'key requerido').regex(/^[a-z][a-z0-9_]*$/, {
  message: 'key debe usar snake_case',
});
const registrationFieldOptionSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    label: z.string().trim().min(1, 'label requerido'),
    value: z.string().trim().min(1, 'value requerido'),
    price: z.number().optional().nullable(),
    limit: z.number().int().nonnegative().optional().nullable(),
  })
  .strict();
const registrationFieldSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    key: z.preprocess((val) => val === '' ? undefined : val, z.string().trim().optional().nullable()),
    label: z.string().trim().min(1, 'label requerido'),
    type: z.enum(registrationFieldTypes),
    required: z.boolean().default(false),
    placeholder: z.string().trim().optional().nullable(),
    helpText: z.string().trim().optional().nullable(),
    options: z.array(registrationFieldOptionSchema).default([]),
    min: z.number().optional().nullable(),
    max: z.number().optional().nullable(),
    step: z.number().positive().optional().nullable(),
    order: z.coerce.number().int().min(0).optional(),
    system: z.boolean().optional(),
    locked: z.boolean().optional(),
    defaultValue: z.unknown().optional().nullable(),
    logic: z.record(z.unknown()).optional().nullable(),
    price: z.number().optional().nullable(),
    limit: z.number().int().nonnegative().optional().nullable(),
    richText: z.record(z.unknown()).optional().nullable(),
    accept: z.string().trim().optional().nullable(),
  })
  .strict()
  .superRefine((field, ctx) => {
    if ((field.type === 'select' || field.type === 'radio') && field.options.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['options'],
        message: 'select y radio requieren al menos una opcion',
      });
    }
  });

const navigationRuleSchema = z
  .object({
    if: z
      .object({
        field: z.string().trim().min(1),
        equals: z.string().trim(),
      })
      .strict()
      .optional()
      .nullable(),
    goTo: z.string().trim().min(1),
  })
  .strict();

const navigationSchema = z
  .object({
    rules: z.array(navigationRuleSchema).default([]),
    default: z.string().trim().min(1).default('submit'),
  })
  .strict();

const sectionSchema = z
  .object({
    id: z.string().trim().min(1).optional(),
    title: z.string().trim().optional().default(''),
    description: z.string().trim().optional().default(''),
    fields: z.array(registrationFieldSchema).default([]),
    navigation: navigationSchema.optional().nullable(),
  })
  .strict();

const registrationFormSchemaSchema = z
  .object({
    version: z.coerce.number().int().min(1).default(1),
    title: z.string().trim().optional().default(''),
    description: z.string().trim().optional().default(''),
    submitLabel: z.string().trim().optional().default('Enviar inscripcion'),
    paymentInfo: z.string().trim().optional().nullable(),
    fields: z.array(registrationFieldSchema).optional(),
    sections: z.array(sectionSchema).optional(),
  })
  .strict()
  .refine((data) => {
    return (data.fields && data.fields.length > 0) || (data.sections && data.sections.length > 0);
  }, {
    message: 'Debes definir al menos un campo o una sección',
  });
const eventIdParamsSchema = z
  .object({
    eventId: uuidSchema,
  })
  .strict();
const publicEventParamsSchema = z
  .object({
    slug: z.string().trim().min(1, 'Slug requerido'),
  })
  .strict();
const publicRegistrationBodySchema = z
  .object({
    participant_credential: z.string().trim().max(255).optional(),
    full_name: z.string().trim().min(1, 'Nombre completo requerido'),
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
    phone: z.string().trim().min(1, 'Teléfono requerido').max(30, 'Teléfono demasiado largo'),
    ticket_type: z.string().trim().max(100, 'Tipo de entrada demasiado largo').optional().nullable().or(z.literal('')),
    coupon_code: z.string().trim().max(80, 'Código de cupón demasiado largo').optional().nullable().or(z.literal('')),
    additional_data: objectSchema.default({}),
  })
  .strict();
const staffParamsSchema = z
  .object({
    eventId: uuidSchema,
    staffId: uuidSchema,
  })
  .strict();
const registrationParamsSchema = z
  .object({
    eventId: uuidSchema,
    regId: uuidSchema,
  })
  .strict();
const registrationProfileLinkBodySchema = z.object({
  participantProfileId: uuidSchema,
  previousProfileId: uuidSchema.optional(),
  reason: z.string().trim().min(5).max(500).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.previousProfileId && !value.reason) ctx.addIssue({ code: 'custom', path: ['reason'], message: 'Indicá el motivo de la corrección de identidad.' });
});
const paginationQuerySchema = (defaultLimit, maxLimit) =>
  z
    .object({
      page: z.coerce.number().int().min(1, 'La página debe ser mayor o igual a 1').default(1),
      limit: z
        .coerce.number()
        .int()
        .min(1, 'El límite debe ser mayor o igual a 1')
        .max(maxLimit, `El límite no puede superar ${maxLimit}`)
        .default(defaultLimit),
    })
    .strict();

const optionalSearchQuerySchema = z.preprocess((value) => {
  if (typeof value !== 'string') return value;

  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}, z.string().min(1).optional());

const registrationSortFields = [
  'created_at',
  'full_name',
  'email',
  'payment_status',
  'checked_in',
  'ticket_price',
  'paid_at',
];
const registrationStatusFields = ['pending', 'paid', 'failed', 'refunded', 'manual_approved', 'incident'];
const exportFormatFields = ['csv', 'xlsx'];

const eventStatusFields = ['draft', 'active', 'finished', 'archived'];
const staffRoleFields = ['coordinator', 'checker', 'lead', 'kiosk'];
const staffStatusFields = ['active', 'inactive', 'suspended'];
const auditActionFields = [
  'login',
  'logout',
  'create_event',
  'edit_event',
  'archive_event',
  'create_staff',
  'edit_staff',
  'deactivate_staff',
  'mark_paid',
  'checkin_qr',
  'create_admin',
  'edit_admin',
  'toggle_admin_status',
  'update_registration_email',
  'reject_registration',
  'activate_emergency_control',
  'revoke_emergency_control',
];
const auditEntityFields = ['auth', 'event', 'staff', 'registration', 'admin'];

const loginBodySchema = z
  .object({
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
    password: z.string().min(1, 'Contraseña requerida'),
  })
  .strict();

const refreshBodySchema = z
  .object({
    refreshToken: z.string().trim().min(1, 'Refresh token requerido').optional(),
  })
  .strict();

const logoutBodySchema = z
  .object({
    refreshToken: z.string().trim().min(1, 'Refresh token requerido').optional(),
  })
  .strict();

const attendeeLoginBodySchema = z
  .object({
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
    password: z.string().min(1, 'Contraseña requerida'),
  })
  .strict();

const attendeeMagicLoginBodySchema = z
  .object({
    token: z.string().trim().min(1, 'Token requerido'),
  })
  .strict();

const attendeeUpdateProfileBodySchema = z
  .object({
    fullName: z.string().trim().min(1, 'Nombre completo requerido'),
  })
  .strict();

const attendeeUpdatePasswordBodySchema = z
  .object({
    currentPassword: z.string().min(1, 'Contraseña actual requerida'),
    newPassword: z.string().min(8, 'La nueva contraseña debe tener al menos 8 caracteres'),
  })
  .strict();

const attendeeUpdatePreferencesBodySchema = z
  .object({
    settings: objectSchema,
  })
  .strict();

const passwordResetRequestBodySchema = z
  .object({
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
  })
  .strict();

const passwordResetConfirmBodySchema = z
  .object({
    token: z.string().trim().min(1, 'Token requerido'),
    newPassword: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
  })
  .strict();

const updateSystemSettingsBodySchema = z
  .object({
    global_email: z.object({
      enabled: z.boolean().optional(),
      provider: z.enum(['smtp', 'resend']).optional(),
      from_email: z.string().trim().optional(),
      from: z.string().trim().email().optional(),
      credentials: z.object({
        host: z.string().trim().optional(),
        port: z.coerce.number().int().optional(),
        user: z.string().trim().optional(),
        secure: z.boolean().optional(),
        pass: z.string().optional()
      }).optional()
    }).optional(),
    global_billing: z.object({
      enabled: z.boolean().optional(),
      currency: z.string().trim().optional(),
      marketplace_fee: z.coerce.number().min(0).max(100).optional(),
      tax_rate: z.coerce.number().optional(),
      mercadopago_token: z.string().optional()
    }).optional(),
    platform_access: z.object({ require_superadmin_mfa: z.boolean().optional(), session_duration_hours: z.coerce.number().int().min(1).max(168).optional(), password_reset_ttl_minutes: z.coerce.number().int().min(5).max(1440).optional() }).optional(),
    platform_data: z.object({ audit_retention_days: z.coerce.number().int().min(30).max(3650).optional(), export_retention_hours: z.coerce.number().int().min(1).max(720).optional(), privacy_contact: z.string().trim().optional() }).optional(),
    platform_maintenance: z.object({ maintenance_mode: z.boolean().optional(), maintenance_message: z.string().trim().max(500).optional() }).optional(),
    platform_features: z.object({ beta_features_enabled: z.boolean().optional(), release_channel: z.enum(['stable', 'beta']).optional() }).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar',
  });

const eventListQuerySchema = paginationQuerySchema(20, 100).extend({
  status: z.enum(eventStatusFields).optional(),
  search: optionalSearchQuerySchema,
  organizationId: uuidSchema.optional(),
  dateFrom: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha desde inválida').optional(),
  dateTo: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha hasta inválida').optional(),
});

const superadminAdminsQuerySchema = paginationQuerySchema(20, 100).extend({
  search: optionalSearchQuerySchema,
  organizationId: uuidSchema.optional(),
  role: z.enum(['admin', 'owner']).optional(),
  status: z.enum(['active', 'inactive', 'suspended', 'pending']).optional(),
  securityRisk: z.enum(['pending_invitation', 'no_2fa', 'inactive_30']).optional(),
});

const superadminPlatformDashboardQuerySchema = z
  .object({
    period: z.enum(['3', '6', '12', '24']).default('12'),
    organizationId: uuidSchema.optional(),
    billingStatus: z.enum(['current', 'pending', 'overdue', 'failed']).optional(),
    search: optionalSearchQuerySchema,
  })
  .strict();

const adminIdParamsSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

const createAdminBodySchema = z
  .object({
    fullName: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120, 'El nombre es demasiado largo'),
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
    password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128, 'La contraseña es demasiado larga'),
    organizationId: uuidSchema,
    role: z.enum(['admin', 'owner']).optional(),
  })
  .strict();

const adminAccountActionBodySchema = z
  .object({
    action: z.enum(['resend_invitation', 'force_password_change', 'suspend', 'reactivate', 'revoke_sessions']),
  })
  .strict();

const createOrganizationBodySchema = z
  .object({
    name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(255, 'El nombre es demasiado largo'),
    planId: z.string().uuid('ID de plan inválido'),
    currency: z.string().min(3).max(3).optional(),
    ownerFullName: z.string().trim().min(2, 'El nombre del dueño debe tener al menos 2 caracteres').max(120, 'El nombre es demasiado largo'),
    ownerEmail: z.string().trim().min(1, 'Email del dueño requerido').email('Email del dueño inválido'),
    ownerPassword: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128, 'La contraseña es demasiado larga'),
  })
  .strict();

const createOwnerBodySchema = z
  .object({
    fullName: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120, 'El nombre es demasiado largo'),
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
    password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128, 'La contraseña es demasiado larga'),
  })
  .strict();

const updateAdminBodySchema = z
  .object({
    fullName: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(120, 'El nombre es demasiado largo').optional(),
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido').optional(),
    password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128, 'La contraseña es demasiado larga').optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar',
  });

const createEventBodySchema = z
  .object({
    name: z.string().trim().min(1, 'Nombre requerido'),
    description: z.string().trim().min(1).optional().nullable(),
    dates: z
      .object({
        startDate: z.string().trim().min(1, 'startDate requerido'),
        endDate: z.string().trim().min(1, 'endDate requerido'),
      })
      .strict(),
    location: objectSchema.optional().nullable(),
    settings: objectSchema.optional().nullable(),
    registration_mode: z.enum(['quick', 'basic', 'custom']).optional(),
    status: z.enum(eventStatusFields).optional(),
    adminId: z.preprocess((val) => (val === '' || val === null ? undefined : val), uuidSchema.optional()),
  })
  .strict();

const updateEventParamsSchema = z
  .object({
    eventId: uuidSchema,
  })
  .strict();

const updateEventBodySchema = z
  .object({
    name: z.string().trim().min(1, 'Nombre requerido').optional(),
    description: z.string().trim().min(1).optional().nullable(),
    dates: z
      .object({
        startDate: z.string().trim().min(1, 'startDate requerido'),
        endDate: z.string().trim().min(1, 'endDate requerido'),
      })
      .strict()
      .optional(),
    location: objectSchema.optional().nullable(),
    settings: objectSchema.optional().nullable(),
    registration_mode: z.enum(['quick', 'basic', 'custom']).optional(),
    status: z.enum(eventStatusFields).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar',
  });

const getEventFormSchemaValidation = {
  params: eventIdParamsSchema,
};

const updateEventFormSchemaBodySchema = z
  .object({
    registrationFormSchema: registrationFormSchemaSchema,
  })
  .strict();

const getRegistrationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1, 'La página debe ser mayor o igual a 1').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'El límite debe ser mayor o igual a 1')
    .max(500, 'El límite no puede superar 500')
    .default(500),
  status: z.enum(registrationStatusFields).optional(),
  search: optionalSearchQuerySchema,
  sort: z.enum(registrationSortFields).default('created_at'),
  skipStats: z.coerce.boolean().optional(),
}).strict();

const markPaidBodySchema = z
  .object({
    notes: z.string().trim().min(1).optional().nullable(),
  })
  .strict();

const refundBodySchema = z
  .object({
    reason: z.string().trim().min(5).max(1000),
    confirm: z.literal(true),
  })
  .strict();

const emergencyControlBodySchema = z.object({
  scope: z.enum(['global', 'organization', 'event']).optional(),
  organizationId: z.string().uuid().optional().nullable(),
  eventId: z.string().uuid().optional().nullable(),
  pauseCheckouts: z.boolean().optional().default(false),
  pauseSales: z.boolean().optional().default(false),
  pauseRegistrations: z.boolean().optional().default(false),
  pauseManualOperations: z.boolean().optional().default(false),
  reason: z.string().trim().min(5).max(1000),
  confirm: z.literal(true),
}).strict();

const emergencyRevokeBodySchema = z.object({
  reason: z.string().trim().min(5).max(1000),
  confirm: z.literal(true),
}).strict();

const manualRegistrationBodySchema = z.object({
  participantCredential: z.string().trim().max(255).optional(),
  participantProfileId: uuidSchema.optional(),
  fullName: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(255),
  phone: z.string().trim().max(50).optional().nullable(),
  ticketType: z.string().trim().max(100).optional().nullable(),
  classification: z.enum(['PAID_MANUAL', 'COMPLIMENTARY']),
  paymentMethod: z.enum(['cash', 'bank_transfer', 'complimentary', 'press', 'invitation', 'other']),
  reason: z.enum(['CORTESIA', 'PRENSA', 'INVITACION', 'OTRO']),
  amount: z.coerce.number().finite().min(0).default(0),
  additionalData: objectSchema.optional().default({}),
  notes: z.string().trim().max(1000).optional().nullable(),
}).strict().superRefine((value, ctx) => {
  const complimentaryMethod = ['complimentary', 'press', 'invitation'].includes(value.paymentMethod);
  if (value.classification === 'COMPLIMENTARY' && (!complimentaryMethod || value.amount !== 0)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: 'Las cortesías deben tener método y monto gratuitos' });
  }
  if (value.classification === 'PAID_MANUAL' && (!['cash', 'bank_transfer', 'other'].includes(value.paymentMethod) || value.amount <= 0)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['amount'], message: 'El pago manual requiere método válido y monto mayor a cero' });
  }
  if (typeof value.additionalData?.document_number !== 'string' || value.additionalData.document_number.trim().length === 0) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['additionalData', 'document_number'], message: 'El Documento / DNI es obligatorio para una inscripción manual' });
  }
});

const scannerBodySchema = z
  .object({
    code: z.string().trim().min(1, 'Codigo QR requerido').max(255, 'Codigo QR demasiado largo'),
    clientScanId: z.string().uuid('Identificador de escaneo inválido').optional(),
    offlineScannedAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

const participantCredentialProfileParamsSchema = z.object({
  profileId: z.string().uuid('Perfil inválido'),
}).strict();

const participantCredentialActionParamsSchema = z.object({
  credentialId: z.string().uuid('Credencial inválida'),
}).strict();

const participantCredentialReasonBodySchema = z.object({
  reason: z.string().trim().max(500, 'El motivo no puede superar 500 caracteres').optional().nullable(),
}).strict();
const participantListQuerySchema = z.object({
  eventId: uuidSchema.optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).strict();

const attendanceControlParamsSchema = z.object({ eventId: uuidSchema, controlId: uuidSchema }).strict();
const attendanceRegistrationParamsSchema = z.object({ eventId: uuidSchema, controlId: uuidSchema, registrationId: uuidSchema }).strict();
const attendanceControlCreateBodySchema = z.object({ name: z.string().trim().min(1).max(160), position: z.coerce.number().int().min(1) }).strict();
const attendanceControlUpdateBodySchema = z.object({ name: z.string().trim().min(1).max(160).optional(), position: z.coerce.number().int().min(1).optional() }).strict().refine((value) => Object.keys(value).length > 0);
const attendanceReasonBodySchema = z.object({ reason: z.string().trim().min(1).max(500) }).strict();
const attendanceAddRosterBodySchema = z.object({ registrationId: uuidSchema, reason: z.string().trim().min(1).max(500) }).strict();
const attendancePresenceBodySchema = z.object({ present: z.boolean(), reason: z.string().trim().max(500).optional() }).strict();
const attendanceScanBodySchema = z.object({ code: z.string().trim().min(1).max(255), clientScanId: uuidSchema.optional() }).strict();
const attendanceRosterQuerySchema = z.object({
  status: z.enum(['PRESENT', 'PENDING']).optional(),
  search: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
}).strict();
const attendanceParticipantHistoryParamsSchema = attendanceRegistrationParamsSchema;
const attendanceIncidentParamsSchema = z.object({ eventId: uuidSchema, incidentId: uuidSchema }).strict();
const attendanceIncidentQuerySchema = z.object({
  status: z.enum(['PENDING_REVIEW', 'IN_CONTACT', 'LOCATED_VERIFIED', 'RESOLVED']).optional(),
  controlId: uuidSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
}).strict();
const attendanceIncidentCreateBodySchema = z.object({
  registrationId: uuidSchema,
  reason: z.string().trim().min(1).max(120),
  notes: z.string().trim().max(1000).optional(),
}).strict();
const attendanceIncidentUpdateBodySchema = z.object({
  status: z.enum(['PENDING_REVIEW', 'IN_CONTACT', 'LOCATED_VERIFIED', 'RESOLVED']),
  note: z.string().trim().max(1000).optional(),
}).strict();

const addStaffBodySchema = z
  .object({
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
    fullName: z.string().trim().min(1, 'Nombre completo requerido'),
    role: z.enum(staffRoleFields).default('checker'),
    permissions: objectSchema.default({}),
  })
  .strict();

const updateStaffBodySchema = z
  .object({
    role: z.enum(staffRoleFields).optional(),
    permissions: objectSchema.optional(),
    status: z.enum(staffStatusFields).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar',
  });

const staffActionParamsSchema = staffParamsSchema;
const registrationActionParamsSchema = registrationParamsSchema;
const resendRegistrationQrValidation = { params: registrationActionParamsSchema };

// ── Location ──────────────────────────────────────────────────────────────────

const postLocationBodySchema = z
  .object({
    latitude: z
      .number({ required_error: 'latitude es obligatorio', invalid_type_error: 'latitude debe ser un número' })
      .min(-90,  'latitude debe estar entre -90 y 90')
      .max(90,   'latitude debe estar entre -90 y 90'),
    longitude: z
      .number({ required_error: 'longitude es obligatorio', invalid_type_error: 'longitude debe ser un número' })
      .min(-180, 'longitude debe estar entre -180 y 180')
      .max(180,  'longitude debe estar entre -180 y 180'),
    accuracy: z.number().positive('accuracy debe ser mayor a 0').optional().nullable(),
    timestamp: z.string().datetime({ message: 'timestamp debe ser ISO 8601' }).optional().nullable(),
  })
  .strict();

const getLocationsQuerySchema = z
  .object({
    history: z.enum(['true', 'false']).optional(),
    hours: z.coerce
      .number()
      .int()
      .min(1,  'hours debe ser al menos 1')
      .max(24, 'hours no puede superar 24')
      .optional(),
  })
  .strict();

const getAuditLogsQuerySchema = paginationQuerySchema(50, 100).extend({
  action: z.string().trim().min(1).max(100).optional(),
  entity: z.string().trim().min(1).max(100).optional(),
  organizationId: uuidSchema.optional(),
  eventId: uuidSchema.optional(),
  search: optionalSearchQuerySchema,
  from: z.string().datetime({ message: 'from debe ser ISO 8601' }).optional(),
  to: z.string().datetime({ message: 'to debe ser ISO 8601' }).optional(),
});

const exportQueryBaseSchema = z
  .object({
    page: z.coerce.number().int().min(1, 'La pagina debe ser mayor o igual a 1').default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1, 'El limite debe ser mayor o igual a 1')
      .max(100, 'El limite no puede superar 100')
      .default(50),
    format: z.enum(exportFormatFields).default('csv'),
    search: optionalSearchQuerySchema,
  })
  .strict();

const exportRegistrationsQuerySchema = exportQueryBaseSchema.extend({
  status: z.enum(registrationStatusFields).optional(),
  sort: z.enum(registrationSortFields).default('created_at'),
});

const exportPaymentsQuerySchema = exportQueryBaseSchema.extend({
  status: z.enum(registrationStatusFields).optional(),
  sort: z.enum(['created_at', 'paid_at', 'full_name', 'email', 'ticket_price']).default('paid_at'),
});

const exportStaffQuerySchema = exportQueryBaseSchema.extend({
  status: z.enum(staffStatusFields).optional(),
});

const exportCheckinsQuerySchema = exportQueryBaseSchema.extend({
  from: z.string().datetime({ message: 'from debe ser ISO 8601' }).optional(),
  to: z.string().datetime({ message: 'to debe ser ISO 8601' }).optional(),
});

const financeExportQuerySchema = exportQueryBaseSchema.extend({
  page: z.coerce.number().int().min(1, 'La pagina debe ser mayor o igual a 1').default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1, 'El limite debe ser mayor o igual a 1')
    .max(100, 'El limite no puede superar 100')
    .default(100),
});

const requestMagicLinkBodySchema = z
  .object({
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
  })
  .strict();

const attendeeMagicLoginValidation = {
  body: z
    .object({
      token: z.string().trim().min(1, 'Token requerido'),
    })
    .strict(),
};

module.exports = {
  loginValidation: { body: loginBodySchema },
  refreshValidation: { body: refreshBodySchema },
  logoutValidation: { body: logoutBodySchema },
  requestPasswordResetValidation: { body: passwordResetRequestBodySchema },
  confirmPasswordResetValidation: { body: passwordResetConfirmBodySchema },
  updateSystemSettingsValidation: { body: updateSystemSettingsBodySchema },
  attendeeLoginValidation: { body: attendeeLoginBodySchema },
  requestMagicLinkBodySchema: { body: requestMagicLinkBodySchema },
  attendeeMagicLoginValidation: attendeeMagicLoginValidation,
  attendeeUpdateProfileValidation: { body: attendeeUpdateProfileBodySchema },
  attendeeUpdatePasswordValidation: { body: attendeeUpdatePasswordBodySchema },
  attendeeUpdatePreferencesValidation: { body: attendeeUpdatePreferencesBodySchema },
  getAllEventsValidation: { query: eventListQuerySchema },
  getSuperadminAdminsValidation: { query: superadminAdminsQuerySchema },
  getSuperadminPlatformDashboardValidation: { query: superadminPlatformDashboardQuerySchema },
  createAdminValidation: { body: createAdminBodySchema },
  getAdminAccountValidation: { params: adminIdParamsSchema },
  adminAccountActionValidation: { params: adminIdParamsSchema, body: adminAccountActionBodySchema },
  createOrganizationValidation: { body: createOrganizationBodySchema },
  createOwnerValidation: { body: createOwnerBodySchema },
  updateAdminValidation: { params: adminIdParamsSchema, body: updateAdminBodySchema },
  toggleAdminStatusValidation: { params: adminIdParamsSchema },
  createEventValidation: { body: createEventBodySchema },
  updateEventValidation: {
    params: updateEventParamsSchema,
    body: updateEventBodySchema,
  },
  deleteEventValidation: { params: eventIdParamsSchema },
  getEventStatsValidation: { params: eventIdParamsSchema },
  getEventFinanceDashboardValidation: { params: eventIdParamsSchema },
  exportFinanceDashboardValidation: { query: financeExportQuerySchema },
  getPublicEventValidation: { params: publicEventParamsSchema },
  createPublicRegistrationValidation: {
    params: publicEventParamsSchema,
    body: publicRegistrationBodySchema,
  },
  getEventFormSchemaValidation,
  updateEventFormSchemaValidation: {
    params: eventIdParamsSchema,
    body: updateEventFormSchemaBodySchema,
  },
  getRegistrationsValidation: { query: getRegistrationsQuerySchema },
  linkRegistrationProfileValidation: {
    params: registrationParamsSchema,
    body: registrationProfileLinkBodySchema,
  },
  markPaidValidation: {
    params: registrationActionParamsSchema,
    body: markPaidBodySchema,
  },
  refundRegistrationValidation: {
    params: registrationActionParamsSchema,
    body: refundBodySchema,
  },
  createManualRegistrationValidation: {
    params: eventIdParamsSchema,
    body: manualRegistrationBodySchema,
  },
  emergencyControlValidation: { body: emergencyControlBodySchema },
  emergencyRevokeValidation: { body: emergencyRevokeBodySchema },
  scanRegistrationValidation: {
    params: eventIdParamsSchema,
    body: scannerBodySchema,
  },
  listParticipantCredentialsValidation: { params: participantCredentialProfileParamsSchema },
  issueParticipantCredentialValidation: { params: participantCredentialProfileParamsSchema, body: z.object({}).strict() },
  reissueParticipantCredentialValidation: { params: participantCredentialProfileParamsSchema, body: participantCredentialReasonBodySchema },
  revokeParticipantCredentialValidation: { params: participantCredentialActionParamsSchema, body: participantCredentialReasonBodySchema },
  participantListValidation: { query: participantListQuerySchema },
  participantProfileValidation: { params: participantCredentialProfileParamsSchema },
  participantCardActionValidation: { params: participantCredentialProfileParamsSchema, body: participantCredentialReasonBodySchema },
  attendanceControlListValidation: { params: eventIdParamsSchema },
  attendanceControlCreateValidation: { params: eventIdParamsSchema, body: attendanceControlCreateBodySchema },
  attendanceControlActionValidation: { params: attendanceControlParamsSchema },
  attendanceControlUpdateValidation: { params: attendanceControlParamsSchema, body: attendanceControlUpdateBodySchema },
  attendanceRosterListValidation: { params: attendanceControlParamsSchema, query: attendanceRosterQuerySchema },
  attendanceRosterAddValidation: { params: attendanceControlParamsSchema, body: attendanceAddRosterBodySchema },
  attendanceRosterEntryValidation: { params: attendanceRegistrationParamsSchema, body: attendanceReasonBodySchema },
  attendancePresenceValidation: { params: attendanceRegistrationParamsSchema, body: attendancePresenceBodySchema },
  attendanceScanValidation: { params: attendanceControlParamsSchema, body: attendanceScanBodySchema },
  attendanceParticipantHistoryValidation: { params: attendanceParticipantHistoryParamsSchema },
  attendanceIncidentListValidation: { params: eventIdParamsSchema, query: attendanceIncidentQuerySchema },
  attendanceIncidentCreateValidation: { params: attendanceControlParamsSchema, body: attendanceIncidentCreateBodySchema },
  attendanceIncidentUpdateValidation: { params: attendanceIncidentParamsSchema, body: attendanceIncidentUpdateBodySchema },
  cancelRegistrationValidation: { params: registrationActionParamsSchema },
  resendRegistrationQrValidation,
  getStaffValidation: { params: eventIdParamsSchema },
  addStaffValidation: {
    params: eventIdParamsSchema,
    body: addStaffBodySchema,
  },
  updateStaffValidation: {
    params: staffActionParamsSchema,
    body: updateStaffBodySchema,
  },
  removeStaffValidation: { params: staffActionParamsSchema },
  // Location
  postLocationValidation: {
    params: eventIdParamsSchema,
    body: postLocationBodySchema,
  },
  getLocationsValidation: {
    params: eventIdParamsSchema,
    query: getLocationsQuerySchema,
  },
  exportRegistrationsValidation: {
    params: eventIdParamsSchema,
    query: exportRegistrationsQuerySchema,
  },
  exportPaymentsValidation: {
    params: eventIdParamsSchema,
    query: exportPaymentsQuerySchema,
  },
  exportStaffValidation: {
    params: eventIdParamsSchema,
    query: exportStaffQuerySchema,
  },
  exportCheckinsValidation: {
    params: eventIdParamsSchema,
    query: exportCheckinsQuerySchema,
  },
  getAuditLogsValidation: {
    query: getAuditLogsQuerySchema,
  },
  registrationStatusFields,
  registrationSortFields,
  registrationFieldTypes,
  auditActionFields,
  auditEntityFields,
};

