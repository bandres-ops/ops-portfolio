const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { requireAttendeeContext } = require('../auth/identityContext');
const { queuePasswordChangedEmail } = require('../services/passwordChangedEmail');

const getProfile = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    const result = await db.query(
      `SELECT id, email, full_name, settings, created_at FROM attendees WHERE id = $1 LIMIT 1`,
      [attendeeId]
    );
    const attendee = result.rows[0];

    if (!attendee) {
      throw new AppError('Asistente no encontrado', 404, 'NOT_FOUND');
    }

    res.json({
      success: true,
      data: {
        id: attendee.id,
        email: attendee.email,
        fullName: attendee.full_name,
        settings: attendee.settings,
        createdAt: attendee.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    const { fullName } = req.body;

    if (!fullName) {
      throw new AppError('El nombre es requerido', 400, 'BAD_REQUEST');
    }

    const result = await db.query(
      `UPDATE attendees SET full_name = $1, updated_at = NOW() WHERE id = $2 RETURNING id, email, full_name, settings`,
      [fullName, attendeeId]
    );

    res.json({
      success: true,
      data: {
        id: result.rows[0].id,
        email: result.rows[0].email,
        fullName: result.rows[0].full_name,
        settings: result.rows[0].settings,
      },
    });
  } catch (err) {
    next(err);
  }
};

const updatePassword = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      throw new AppError('Faltan contraseñas', 400, 'BAD_REQUEST');
    }

    const result = await db.query(
      `SELECT password_hash FROM attendees WHERE id = $1 LIMIT 1`,
      [attendeeId]
    );
    const attendee = result.rows[0];

    const isValid = await bcrypt.compare(currentPassword, attendee.password_hash);
    if (!isValid) {
      throw new AppError('Contraseña actual incorrecta', 401, 'INVALID_CREDENTIALS');
    }

    const salt = await bcrypt.genSalt(12);
    const newHash = await bcrypt.hash(newPassword, salt);

    await db.query(
      `UPDATE attendees SET password_hash = $1, token_version = token_version + 1, updated_at = NOW() WHERE id = $2`,
      [newHash, attendeeId]
    );

    // Queue the security alert email
    const fullUserResult = await db.query('SELECT * FROM attendees WHERE id = $1', [attendeeId]);
    await queuePasswordChangedEmail({ user: fullUserResult.rows[0] });

    // After password change, we revoke all other sessions implicitly by token_version, but current one is invalid too.
    res.json({ success: true, message: 'Contraseña actualizada. Inicia sesión nuevamente.' });
  } catch (err) {
    next(err);
  }
};

const updatePreferences = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    const { settings } = req.body;

    if (!settings || typeof settings !== 'object') {
      throw new AppError('Settings invalido', 400, 'BAD_REQUEST');
    }

    const result = await db.query(
      `UPDATE attendees SET settings = $1, updated_at = NOW() WHERE id = $2 RETURNING settings`,
      [settings, attendeeId]
    );

    res.json({
      success: true,
      data: {
        settings: result.rows[0].settings,
      },
    });
  } catch (err) {
    next(err);
  }
};

const getHistory = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    
    // First get the attendee email
    const attendeeResult = await db.query(`SELECT email FROM attendees WHERE id = $1 LIMIT 1`, [attendeeId]);
    const email = attendeeResult.rows[0]?.email;

    if (!email) {
       throw new AppError('Asistente no encontrado', 404, 'NOT_FOUND');
    }

    // Since registrations are tied to email historically (not attendee_id directly due to public purchases),
    // we query registrations by email
    const result = await db.query(
      `SELECT r.id, r.event_id, r.ticket_type, r.ticket_price, r.payment_status, r.created_at, r.checked_in, r.holder_profile_status, r.qr_code as qr_payload,
              e.name as event_name, e.start_date, e.end_date, e.location
       FROM registrations r
       JOIN events e ON r.event_id = e.id
       WHERE r.email = $1
       ORDER BY e.start_date DESC`,
      [email]
    );

    const now = new Date();
    
    const activeTickets = [];
    const upcomingEvents = [];
    const pastEvents = [];

    result.rows.forEach(reg => {
      const isPast = new Date(reg.end_date) < now;
      if (reg.payment_status === 'paid' && !isPast && !reg.checked_in) {
        activeTickets.push(reg);
      }
      
      if (isPast) {
        pastEvents.push(reg);
      } else {
        upcomingEvents.push(reg);
      }
    });

    res.json({
      success: true,
      data: {
        activeTickets,
        upcomingEvents,
        pastEvents,
        allPurchases: result.rows,
      },
    });
  } catch (err) {
    next(err);
  }
};

const deleteAccount = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    
    // Anonymize the attendee to keep purchase history intact
    // We update email to a deleted UUID format, and clear the full_name and password
    const deletedEmail = `deleted_${attendeeId}@identifikte.local`;
    
    await db.query(
      `UPDATE attendees 
       SET email = $1, 
           full_name = 'Usuario Eliminado', 
           password_hash = 'deleted', 
           settings = '{}',
           token_version = token_version + 1,
           updated_at = NOW() 
       WHERE id = $2`,
      [deletedEmail, attendeeId]
    );
    
    res.json({ success: true, message: 'Cuenta eliminada exitosamente' });
  } catch (err) {
    next(err);
  }
};

const exportData = async (req, res, next) => {
  try {
    const attendeeId = requireAttendeeContext(req).id;
    
    const attendeeResult = await db.query(`SELECT * FROM attendees WHERE id = $1 LIMIT 1`, [attendeeId]);
    const attendee = attendeeResult.rows[0];

    const regResult = await db.query(
      `SELECT r.*, e.name as event_name 
       FROM registrations r 
       JOIN events e ON r.event_id = e.id 
       WHERE r.email = $1`, 
      [attendee.email]
    );

    const exportData = {
      profile: {
        id: attendee.id,
        email: attendee.email,
        fullName: attendee.full_name,
        settings: attendee.settings,
        createdAt: attendee.created_at,
      },
      registrations: regResult.rows,
    };

    res.json({
      success: true,
      data: exportData
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  updatePassword,
  updatePreferences,
  getHistory,
  deleteAccount,
  exportData,
};

