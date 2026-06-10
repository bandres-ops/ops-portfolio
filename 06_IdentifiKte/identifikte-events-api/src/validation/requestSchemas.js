const { z } = require('zod');

const uuidSchema = z.string().uuid({ message: 'Debe ser un UUID válido' });

const objectSchema = z.record(z.unknown());

const registrationSortFields = [
  'created_at',
  'full_name',
  'email',
  'payment_status',
  'checked_in',
  'ticket_price',
  'paid_at',
];

const loginBodySchema = z
  .object({
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
    password: z.string().min(1, 'Contraseña requerida'),
  })
  .strict();

const refreshBodySchema = z
  .object({
    refreshToken: z.string().trim().min(1, 'Refresh token requerido'),
  })
  .strict();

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
    adminId: uuidSchema,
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
    status: z.string().trim().min(1, 'Estado requerido').optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Debe enviar al menos un campo para actualizar',
  });

const getRegistrationsQuerySchema = z.object({
  page: z.string().optional().default('1'),
  limit: z.string().optional().default('50'),
  status: z.string().optional(),
  search: z.string().optional(),
  sort: z.enum(registrationSortFields).default('created_at'),
});

module.exports = {
  loginValidation: { body: loginBodySchema },
  refreshValidation: { body: refreshBodySchema },
  createEventValidation: { body: createEventBodySchema },
  updateEventValidation: {
    params: updateEventParamsSchema,
    body: updateEventBodySchema,
  },
  getRegistrationsValidation: { query: getRegistrationsQuerySchema },
  registrationSortFields,
};
