const { queueEmailVerificationEmail } = require('../../emailVerificationEmail');
const sendVerificationEmail = async (user, token, options = {}) => {
  const baseUrl = String(require('../../../config/env').ADMIN_FRONTEND_URL || '').replace(/\/$/, '');
  const verifyUrl = `${baseUrl}/verify-email?token=${token}`;

  await queueEmailVerificationEmail(
    {
      to: user.pending_email || user.email,
      fullName: user.full_name,
      verifyUrl,
      organizationId: user.organization_id,
    },
    options
  );
};
module.exports = { sendVerificationEmail };
