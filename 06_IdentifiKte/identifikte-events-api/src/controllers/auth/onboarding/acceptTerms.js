const { AppError } = require('../../../middleware/errorHandler');
const db = require('../../../config/database');
const acceptTerms = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new AppError('No autenticado', 401);
    }
    const { termsVersion, privacyVersion } = req.body;
    if (!termsVersion || !privacyVersion) {
      throw new AppError('Versiones requeridas', 400);
    }
    const ip = req.headers['x-forwarded-for'] || req.connection.remoteAddress;

    await db.query(
      `UPDATE users 
       SET terms_accepted_version = $1, terms_accepted_at = NOW(), 
           privacy_accepted_version = $2, privacy_accepted_at = NOW(),
           terms_accepted_ip = $3
       WHERE id = $4`,
      [termsVersion, privacyVersion, ip, userId]
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};
module.exports = { acceptTerms };
