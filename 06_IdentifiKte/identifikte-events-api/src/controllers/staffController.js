const db = require('../config/database');
const UserRepository = require('../repositories/UserRepository');
const { AppError } = require('../middleware/errorHandler');
const { hashPassword } = require('./authController');
const crypto = require('crypto');
const { tenantStore } = require('../middleware/tenantContext');

// GET /api/events/:eventId/staff
const getStaff = async (req, res, next) => {
  try {
    const { eventId } = req.params;

    const result = await db.query(
      `SELECT
        s.id, s.email, s.full_name, s.role, s.permissions, s.status, s.last_active, s.created_at,
        GREATEST(
          s.last_active,
          (SELECT MAX(sc.scanned_at)
             FROM scans sc
            WHERE sc.event_id = s.event_id AND sc.staff_id = s.id),
          (SELECT MAX(al.timestamp)
             FROM audit_logs al
            WHERE al.event_id = s.event_id AND al.user_id = s.user_id),
          (SELECT MAX(sl.timestamp)
             FROM staff_locations sl
            WHERE sl.event_id = s.event_id AND sl.staff_id = s.id)
        ) AS last_activity_at,
        (SELECT COUNT(*) FROM scans sc WHERE sc.staff_id = s.id
          AND sc.scanned_at >= date_trunc('day', NOW())) AS scans_today,
        (SELECT row_to_json(loc) FROM (
          SELECT latitude, longitude, accuracy, timestamp
          FROM staff_locations sl
          WHERE sl.staff_id = s.id
          ORDER BY sl.timestamp DESC LIMIT 1
        ) loc) AS last_location
       FROM staff s
       WHERE s.event_id = $1
       ORDER BY s.created_at ASC`,
      [eventId]
    );

    res.json({ success: true, data: { staff: result.rows } });
  } catch (err) {
    next(err);
  }
};

// Genera un token de invitación válido por 7 días
const INVITE_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const generateInviteTokenForUser = async (client, userId, orgId, requestContext) => {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + INVITE_TOKEN_TTL_MS);

  await client.query(
    `DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL`,
    [userId]
  );

  await client.query(
    `INSERT INTO password_reset_tokens (
      user_id, token_hash, expires_at, requested_ip, requested_user_agent, organization_id
    ) VALUES ($1, $2, $3, $4, $5, $6)`,
    [userId, tokenHash, expiresAt, requestContext.ipAddress, requestContext.userAgent, orgId]
  );

  return token;
};

// POST /api/events/:eventId/staff
const addStaff = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { email, fullName, role = 'checker', permissions = {} } = req.body;

    const { organizationId } = tenantStore.getStore();
    const requestContext = {
      ipAddress: req.ip || req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || null,
      userAgent: req.headers?.['user-agent'] || null,
    };

    const client = await db.pool.connect();
    let staffResult;
    try {
      await client.query('BEGIN');

      // Crear usuario si no existe, o reutilizar existente
      let user = (await client.query(`SELECT id, email, full_name FROM users WHERE email = $1`, [email.toLowerCase()])).rows[0];

      let isNewUser = false;
      if (!user) {
        isNewUser = true;
        // Asignamos una contraseña "basura" segura para que la cuenta no sea accesible hasta que acepte la invitación
        const dummyPassword = crypto.randomBytes(64).toString('hex');
        user = (await client.query(
          `INSERT INTO users (email, password_hash, full_name, role, organization_id)
           VALUES ($1, $2, $3, 'staff', $4) RETURNING id, email, full_name`,
          [email.toLowerCase(), await hashPassword(dummyPassword), fullName, organizationId]
        )).rows[0];
      }

      // Verificar duplicado en el evento
      const dup = await client.query(`SELECT id FROM staff WHERE event_id = $1 AND user_id = $2`, [eventId, user.id]);
      if (dup.rows.length > 0) throw new AppError('Este usuario ya es staff de este evento', 409, 'DUPLICATE_STAFF');

      staffResult = await client.query(
        `INSERT INTO staff (event_id, user_id, email, full_name, role, permissions, organization_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [eventId, user.id, email.toLowerCase(), fullName, role, JSON.stringify(permissions), organizationId]
      );

      const token = await generateInviteTokenForUser(client, user.id, organizationId, requestContext);
      
      const { queueAdminWelcomeEmail } = require('../services/adminWelcomeEmail');
      await queueAdminWelcomeEmail({ user, token }, { client, correlationId: req.correlationId });

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    req.auditEntityId = staffResult.rows[0].id;

    res.status(201).json({
      success: true,
      data: {
        staff: staffResult.rows[0],
        credentials: {
          email: email.toLowerCase(),
          message: 'Se ha enviado un correo con el enlace para configurar la contraseña',
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/events/:eventId/staff/:staffId
const updateStaff = async (req, res, next) => {
  try {
    const { eventId, staffId } = req.params;
    const { role, permissions, status } = req.body;

    const result = await db.query(
      `UPDATE staff
       SET role = COALESCE($1, role),
           permissions = COALESCE($2::jsonb, permissions),
           status = COALESCE($3, status),
           updated_at = NOW()
       WHERE id = $4 AND event_id = $5
       RETURNING *`,
      [role, permissions ? JSON.stringify(permissions) : null, status, staffId, eventId]
    );

    if (result.rows.length === 0) throw new AppError('Staff no encontrado', 404, 'NOT_FOUND');
    req.auditEntityId = result.rows[0].id;
    res.json({ success: true, data: { staff: result.rows[0] } });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/events/:eventId/staff/:staffId
const removeStaff = async (req, res, next) => {
  try {
    const { eventId, staffId } = req.params;
    const result = await db.query(
      `UPDATE staff SET status = 'inactive', updated_at = NOW() WHERE id = $1 AND event_id = $2`,
      [staffId, eventId]
    );
    if (result.rowCount === 0) throw new AppError('Staff no encontrado', 404, 'NOT_FOUND');
    req.auditEntityId = staffId;
    res.json({ success: true, message: 'Staff desactivado, acceso revocado' });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/events/:eventId/staff/:staffId/permanent
const hardDeleteStaff = async (req, res, next) => {
  try {
    const { eventId, staffId } = req.params;

    // Verify the staff member exists and belongs to this event before deleting
    const check = await db.query(
      `SELECT id, user_id FROM staff WHERE id = $1 AND event_id = $2`,
      [staffId, eventId]
    );
    if (check.rows.length === 0) throw new AppError('Staff no encontrado', 404, 'NOT_FOUND');

    const { user_id } = check.rows[0];

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');

      // Clean up any pending password-reset / invite tokens for this user
      await client.query(
        `DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL`,
        [user_id]
      );

      // Permanently remove the staff row
      await client.query(
        `DELETE FROM staff WHERE id = $1 AND event_id = $2`,
        [staffId, eventId]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    req.auditEntityId = staffId;
    res.json({ success: true, message: 'Miembro del staff eliminado permanentemente' });
  } catch (err) {
    next(err);
  }
};

// POST /api/events/:eventId/staff/:staffId/reset-password
const resetStaffPassword = async (req, res, next) => {
  try {
    const { eventId, staffId } = req.params;

    const staffResult = await db.query(
      `SELECT user_id, email FROM staff WHERE id = $1 AND event_id = $2`,
      [staffId, eventId]
    );

    if (staffResult.rows.length === 0) throw new AppError('Staff no encontrado', 404, 'NOT_FOUND');
    const { user_id, email } = staffResult.rows[0];
    const { organizationId } = tenantStore.getStore();

    const requestContext = {
      ipAddress: req.ip || req.headers?.['x-forwarded-for']?.split(',')[0]?.trim() || null,
      userAgent: req.headers?.['user-agent'] || null,
    };

    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      
      const user = (await client.query('SELECT id, email, full_name FROM users WHERE id = $1', [user_id])).rows[0];
      const token = await generateInviteTokenForUser(client, user.id, organizationId, requestContext);
      
      const { queueAdminWelcomeEmail } = require('../services/adminWelcomeEmail');
      await queueAdminWelcomeEmail({ user, token }, { client, correlationId: req.correlationId });

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    req.auditEntityId = staffId;
    res.json({
      success: true,
      data: {
        credentials: {
          email,
          message: 'Se ha enviado un correo con el enlace para configurar la contraseña',
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { getStaff, addStaff, updateStaff, removeStaff, hardDeleteStaff, resetStaffPassword };

