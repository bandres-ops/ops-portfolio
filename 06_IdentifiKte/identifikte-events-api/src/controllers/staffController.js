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

// POST /api/events/:eventId/staff
const addStaff = async (req, res, next) => {
  try {
    const { eventId } = req.params;
    const { email, fullName, role = 'checker', permissions = {} } = req.body;

    const { organizationId } = tenantStore.getStore();

    // Crear usuario si no existe, o reutilizar existente
    let user = (await db.query(`SELECT id FROM users WHERE email = $1`, [email.toLowerCase()])).rows[0];

    const tempPassword = crypto.randomBytes(6).toString('hex') + 'Kk1!';
    if (!user) {
      user = (await db.query(
        `INSERT INTO users (email, password_hash, full_name, role, organization_id)
         VALUES ($1, $2, $3, 'staff', $4) RETURNING id`,
        [email.toLowerCase(), await hashPassword(tempPassword), fullName, organizationId]
      )).rows[0];
    }

    // Verificar duplicado en el evento
    const dup = await db.query(`SELECT id FROM staff WHERE event_id = $1 AND user_id = $2`, [eventId, user.id]);
    if (dup.rows.length > 0) throw new AppError('Este usuario ya es staff de este evento', 409, 'DUPLICATE_STAFF');

    const staffResult = await db.query(
      `INSERT INTO staff (event_id, user_id, email, full_name, role, permissions, organization_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [eventId, user.id, email.toLowerCase(), fullName, role, JSON.stringify(permissions), organizationId]
    );

    req.auditEntityId = staffResult.rows[0].id;

    res.status(201).json({
      success: true,
      data: {
        staff: staffResult.rows[0],
        credentials: {
          email: email.toLowerCase(),
          temporaryPassword: tempPassword,
          message: 'Credenciales generadas (envío por email pendiente de integración)',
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

// POST /api/events/:eventId/staff/:staffId/reset-password
const resetStaffPassword = async (req, res, next) => {
  try {
    const { eventId, staffId } = req.params;
    const { newPassword } = req.body || {};

    const staffResult = await db.query(
      `SELECT user_id, email FROM staff WHERE id = $1 AND event_id = $2`,
      [staffId, eventId]
    );

    if (staffResult.rows.length === 0) throw new AppError('Staff no encontrado', 404, 'NOT_FOUND');
    const { user_id, email } = staffResult.rows[0];

    const finalPassword = newPassword || (crypto.randomBytes(6).toString('hex') + 'Kk1!');
    const passwordHash = await hashPassword(finalPassword);

    await db.query(`UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [passwordHash, user_id]);

    req.auditEntityId = staffId;
    res.json({
      success: true,
      data: {
        credentials: {
          email,
          temporaryPassword: finalPassword,
          message: newPassword ? 'Contraseña actualizada exitosamente' : 'Contraseña regenerada exitosamente',
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { getStaff, addStaff, updateStaff, removeStaff, resetStaffPassword };

