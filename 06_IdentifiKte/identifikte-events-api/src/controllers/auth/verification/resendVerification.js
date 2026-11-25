const { AppError } = require('../../../middleware/errorHandler');
const db = require('../../../config/database');
const crypto = require('crypto');
const { sha256 } = require('../../../services/controllerSupport/auth/sha256.js');
const {
  sendVerificationEmail,
} = require('../../../services/controllerSupport/auth/sendVerificationEmail.js');
const resendVerification = async (req, res, next) => {
  try {
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    if (!email) throw new AppError('Email requerido', 400);

    await db.withGlobalTransaction(
      { actor: { type: 'system_auth' }, reason: 'resend-email-verification' },
      async (client) => {
        const userRes = await client.query(
          `SELECT id, email, pending_email, full_name, organization_id, email_verified_at
           FROM users
           WHERE (email = $1 OR pending_email = $1) AND status = 'active'
           FOR UPDATE`,
          [email]
        );
        // Ambiguous matches can occur when one account's current address is
        // another account's pending address. Fail closed without identifying either account.
        if (userRes.rows.length !== 1) return;
        const user = userRes.rows[0];
        if (!user) return;

        const isPendingEmailTarget = user.pending_email === email;
        if (user.email_verified_at && !isPendingEmailTarget) return;

        const token = crypto.randomBytes(32).toString('base64url');
        const tokenHash = sha256(token);
        const update = await client.query(
          `UPDATE users
           SET email_verification_token_hash = $1,
               email_verification_expires_at = NOW() + INTERVAL '24 hours'
           WHERE id = $2 AND status = 'active'
             AND (email = $3 OR pending_email = $3)
           RETURNING id`,
          [tokenHash, user.id, email]
        );
        if (update.rowCount > 0) {
          await sendVerificationEmail(user, token, { client, correlationId: req.correlationId });
        }
      }
    );

    res.json({
      success: true,
      message: 'Si el correo existe y requiere verificación, se ha enviado un enlace.',
    });
  } catch (err) {
    next(err);
  }
};
module.exports = { resendVerification };
