import { z } from 'zod';

export const publicRegistrationFormSchema = z
  .object({
    full_name: z.string().trim().min(1, 'Nombre completo requerido'),
    email: z.string().trim().min(1, 'Email requerido').email('Email inválido'),
    phone: z.string().trim().min(1, 'Teléfono requerido').max(30, 'Teléfono demasiado largo'),
    ticket_type: z.string().trim().min(1, 'Tipo de entrada requerido').max(100, 'Tipo de entrada demasiado largo'),
    additional_data: z.string().trim().max(2000, 'Demasiado texto en datos adicionales').optional().default(''),
  })
  .strict();
