const { ADMIN_FRONTEND_URL } = require('../config/env');
const { redactEmail } = require('../utils/redact');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { sendMail } = require('./emailTransport');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { wrapEmailHtml } = require('./email/emailLayout');
const { encrypt, decrypt } = require('./cryptoService');

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildResetLink = (token) => {
  const baseUrl = String(ADMIN_FRONTEND_URL || '').replace(/\/$/, '');
  return `${baseUrl}/reset-password/${encodeURIComponent(token)}`;
};

const buildPasswordResetText = ({ user, token }) => {
  const fullName = String(user?.full_name || 'usuario').trim();
  const resetLink = buildResetLink(token);

  return [
    `Hola, ${fullName}.`,
    '',
    'Recibimos una solicitud para crear una nueva contraseña para tu cuenta de IdentifiKte.',
    '',
    'Abrí este enlace para continuar:',
    resetLink,
    '',
    'Este enlace vence en 30 minutos y solo puede usarse una vez.',
    '',
    'Seguridad: Si no solicitaste este cambio, podés ignorar este correo. Tu contraseña actual no se modificará.',
    '',
    '¿Necesitás ayuda? Respondé este correo o escribinos a soporte@identifikte.app'
  ].join('\n');
};

const buildPasswordResetHtml = ({ user, token }) => {
  const fullName = escapeHtml(user?.full_name || 'usuario');
  const resetLink = escapeHtml(buildResetLink(token));

  const content = `
    <!-- Email Title -->
    <h2 style="margin:0 0 24px 0; font-size:24px; font-weight:700; color:#F5F7F6; letter-spacing:-0.5px;">
      Restablecé tu contraseña
    </h2>
    
    <!-- Email Body -->
    <p style="margin:0 0 16px 0; font-size:16px; line-height:24px; color:#A7AFAC;">
      Hola, ${fullName}.
    </p>
    <p style="margin:0 0 32px 0; font-size:16px; line-height:24px; color:#A7AFAC;">
      Recibimos una solicitud para crear una nueva contraseña para tu cuenta de Identifikte.
    </p>
    
    <!-- CTA Button (table-based for email client compatibility) -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 32px 0;">
      <tr>
        <td align="left">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="background-color:#22B982; border-radius:8px;">
                <a href="${resetLink}" style="display:inline-block; background-color:#22B982; color:#07110D; font-size:16px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:8px; mso-padding-alt:0; text-align:center;">
                  Crear nueva contraseña
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    <!-- Alternative Link -->
    <div style="margin:0 0 32px 0; padding:16px; background-color:#121416; border-radius:8px; border:1px solid #30383A;">
      <p style="margin:0 0 8px 0; font-size:13px; font-weight:600; color:#A7AFAC;">
        O copiá y pegá este enlace en tu navegador:
      </p>
      <p style="margin:0; font-size:13px; color:#22B982; word-break:break-all;">
        <a href="${resetLink}" style="color:#22B982; text-decoration:underline;">${resetLink}</a>
      </p>
    </div>
    
    <!-- Secondary Info -->
    <p style="margin:0 0 16px 0; font-size:14px; line-height:20px; color:#747D79;">
      El enlace vence en 30 minutos y solo puede utilizarse una vez.
    </p>
    
    <!-- Security Info -->
    <p style="margin:0; font-size:14px; line-height:20px; color:#747D79;">
      Si no solicitaste este cambio, podés ignorar este correo. Tu contraseña actual no se modificará.
    </p>
  `;

  return wrapEmailHtml({
    title: 'Restablecé tu contraseña',
    preheader: 'Recibimos una solicitud para crear una nueva contraseña para tu cuenta.',
    content
  });
};

const sendPasswordResetEmail = async ({ user, encryptedToken }) => {
  const emailTo = String(user?.email || '').trim();
  if (!emailTo) {
    throw new AppError('El usuario no tiene email', 400, 'PASSWORD_RESET_EMAIL_REQUIRED');
  }

  let token;
  try {
    token = decrypt(encryptedToken);
  } catch (err) {
    throw new AppError('Error al desencriptar el token de reset', 500, 'TOKEN_DECRYPTION_FAILED');
  }

  const info = await sendMail({
    to: emailTo,
    subject: 'Restablecé tu contraseña de IdentifiKte',
    text: buildPasswordResetText({ user, token }),
    html: buildPasswordResetHtml({ user, token }),
    systemSender: true,
  });

  logger.info(
    {
      userId: user?.id,
      email: redactEmail(emailTo),
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
    },
    'Password reset email sent'
  );

  return info;
};

const queuePasswordResetEmail = async (payload, { client, correlationId } = {}) => {
  const emailTo = String(payload?.user?.email || '').trim();

  if (!emailTo) {
    throw new AppError('El usuario no tiene email para encolar la recuperacion', 400, 'PASSWORD_RESET_EMAIL_REQUIRED');
  }

  const encryptedToken = encrypt(payload.token);
  const securePayload = { ...payload, token: undefined, encryptedToken };

  const job = await enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.PASSWORD_RESET,
    recipientEmail: emailTo,
    payload: securePayload,
    correlationId,
    organizationId: payload?.user?.organization_id || '00000000-0000-0000-0000-000000000001'
  });

  logger.info(
    {
      jobId: job.id,
      userId: payload?.user?.id,
      email: redactEmail(emailTo),
    },
    'Password reset email queued'
  );

  return job;
};

module.exports = {
  sendPasswordResetEmail,
  queuePasswordResetEmail,
  buildPasswordResetHtml,
  buildPasswordResetText,
};
