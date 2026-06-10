const { z } = require('zod');

const uuidSchema = z.string().uuid({ message: 'Debe ser un UUID válido' });

const objectSchema = z.record(z.unknown());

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

module.exports = {
  loginValidation: { body: loginBodySchema },
  refreshValidation: { body: refreshBodySchema },
  createEventValidation: { body: createEventBodySchema },
  updateEventValidation: {
    params: updateEventParamsSchema,
    body: updateEventBodySchema,
  },
};
