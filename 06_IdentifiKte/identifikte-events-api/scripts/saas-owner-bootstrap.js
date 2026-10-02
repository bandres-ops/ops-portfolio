const { z } = require('zod');
const db = require('../src/config/database');
const { hashPassword } = require('../src/controllers/authController');

const SUPERADMIN_BOOTSTRAP_LOCK = [61820, 91745];

const bootstrapInputSchema = z.object({
  email: z.string().trim().min(1, 'El email es requerido').email('El email no es valido'),
  password: z
    .string()
    .min(12, 'La contrasena debe tener al menos 12 caracteres')
    .regex(/[a-z]/, 'La contrasena debe incluir al menos una minuscula')
    .regex(/[A-Z]/, 'La contrasena debe incluir al menos una mayuscula')
    .regex(/[0-9]/, 'La contrasena debe incluir al menos un numero')
    .regex(/[^A-Za-z0-9]/, 'La contrasena debe incluir al menos un simbolo')
    .refine((value) => !/\s/.test(value), 'La contrasena no puede contener espacios'),
  fullName: z.string().trim().min(3, 'El nombre completo es requerido').max(255),
});

const normalizeInput = (input) => ({
  email: input.email.trim().toLowerCase(),
  password: input.password,
  fullName: input.fullName.trim(),
});

const loadSaaSOwnerState = async (client, email) => {
  const [saas_ownerResult, emailResult] = await Promise.all([
    client.query(
      `
        SELECT id, email, full_name, role, status, created_at
        FROM users
        WHERE role = 'saas_owner'
        ORDER BY created_at ASC
        LIMIT 1
      `
    ),
    client.query(
      `
        SELECT id, email, full_name, role, status
        FROM users
        WHERE lower(email) = $1
        LIMIT 1
      `,
      [email]
    ),
  ]);

  return {
    existingSaaSOwner: saas_ownerResult.rows[0] || null,
    existingUser: emailResult.rows[0] || null,
  };
};

const { runWithGlobalContext } = require('../src/middleware/tenantContext');

const createFirstSaaSOwner = async ({ email, password, fullName }) => {
  return runWithGlobalContext({ actor: { type: 'system_auth' }, reason: 'first-saas-owner-bootstrap' }, async () => {
    const normalized = normalizeInput({ email, password, fullName });
    const parsed = bootstrapInputSchema.parse(normalized);
    const client = await db.pool.connect();

    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1, $2)', SUPERADMIN_BOOTSTRAP_LOCK);

      const { existingSaaSOwner, existingUser } = await loadSaaSOwnerState(client, parsed.email);

      if (existingSaaSOwner) {
        const reference = existingSaaSOwner.email ? ` (${existingSaaSOwner.email})` : '';
        throw new Error(`Ya existe un saas_owner${reference}. Este comando solo crea el primero.`);
      }

      if (existingUser) {
        throw new Error('El email ya esta registrado por otro usuario. Usa un email unico.');
      }

      const passwordHash = await hashPassword(parsed.password);
      const result = await client.query(
        `
          INSERT INTO users (email, password_hash, full_name, role, status, organization_id, email_verified_at)
          VALUES ($1, $2, $3, 'saas_owner', 'active', '00000000-0000-0000-0000-000000000001', NOW())
          RETURNING id, email, full_name, role, status, organization_id, email_verified_at, created_at
        `,
        [parsed.email, passwordHash, parsed.fullName]
      );

      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');

      if (error.code === '23505') {
        throw new Error('El email ya esta registrado por otro usuario. Usa un email unico.', {
          cause: error,
        });
      }

      throw new Error(error.message || 'No se pudo crear el saas_owner.', { cause: error });
    } finally {
      client.release();
    }
  });
};

module.exports = {
  bootstrapInputSchema,
  createFirstSaaSOwner,
};
