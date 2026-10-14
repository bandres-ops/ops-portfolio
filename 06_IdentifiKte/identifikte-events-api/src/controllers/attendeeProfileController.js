const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { requireAttendeeContext } = require('../auth/identityContext');
const { queuePasswordChangedEmail } = require('../services/passwordChangedEmail');
const { listOwnedProfiles } = require('../services/attendeePortalService');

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
    // Kept as a compatibility route, but ownership is canonical: historical NULL
    // profile IDs and email-only matches are intentionally excluded.
    const profiles = await listOwnedProfiles(attendeeId);
    const result = await db.withAttendeePublicTransaction(attendeeId, profiles.map((profile) => profile.participant_identity_id), (client) => client.query(
      `SELECT r.id,r.event_id,r.ticket_type,r.ticket_price,r.payment_status,r.created_at,r.checked_in,
              r.holder_profile_status,r.qr_code AS qr_payload,e.name AS event_name,e.start_date,e.end_date,e.location
       FROM registrations_base r JOIN events_base e ON e.id=r.event_id AND e.organization_id=r.organization_id
       WHERE r.participant_profile_id=ANY($1::uuid[]) AND r.deleted_at IS NULL
       ORDER BY e.start_date DESC`,
      [profiles.map((profile) => profile.id)]
    ));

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
    
    await db.withPublicTransaction(async (client) => {
      const identities = await client.query(
        `UPDATE participant_identities SET attendee_id=NULL,updated_at=NOW()
         WHERE attendee_id=$1 RETURNING id`, [attendeeId]
      );
      for (const identity of identities.rows) {
        await client.query(
          `INSERT INTO attendee_identity_link_audit(attendee_id,participant_identity_id,action_code,reason_code)
           VALUES($1,$2,'UNLINKED','ACCOUNT_ANONYMIZED')`, [attendeeId, identity.id]
        );
      }
      await client.query(
        `UPDATE attendees SET email=$1,full_name='Usuario Eliminado',password_hash='deleted',settings='{}',
         token_version=token_version+1,updated_at=NOW() WHERE id=$2`, [deletedEmail, attendeeId]
      );
      await client.query(
        `UPDATE attendee_identity_link_challenges SET consumed_at=NOW()
         WHERE attendee_id=$1 AND consumed_at IS NULL`, [attendeeId]
      );
    });
    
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

    const profiles = await listOwnedProfiles(attendeeId);
    const profileIds = profiles.map((profile) => profile.id);
    const [profileResult, regResult] = await Promise.all([
      db.withAttendeePublicTransaction(attendeeId, profiles.map((profile) => profile.participant_identity_id), (client) => client.query(
        `SELECT id,organization_id,full_name,email,phone,created_at,updated_at
         FROM organization_participant_profiles WHERE id=ANY($1::uuid[])`, [profileIds]
      )),
      db.withAttendeePublicTransaction(attendeeId, profiles.map((profile) => profile.participant_identity_id), (client) => client.query(
        `SELECT r.id,r.event_id,r.participant_profile_id,r.full_name,r.email,r.phone,r.ticket_type,
                r.ticket_price,r.payment_status,r.payment_id,r.qr_code,r.checked_in,r.checked_in_at,
                r.additional_data,r.created_at,r.updated_at,e.name AS event_name
         FROM registrations_base r JOIN events_base e ON e.id=r.event_id AND e.organization_id=r.organization_id
         WHERE r.participant_profile_id=ANY($1::uuid[]) AND r.deleted_at IS NULL`, [profileIds]
      )),
    ]);

    const exportData = {
      profile: {
        id: attendee.id,
        email: attendee.email,
        fullName: attendee.full_name,
        settings: attendee.settings,
        createdAt: attendee.created_at,
      },
        organizationProfiles: profileResult.rows,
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

