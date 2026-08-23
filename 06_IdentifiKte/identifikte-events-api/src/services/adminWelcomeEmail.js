const { ADMIN_FRONTEND_URL } = require('../config/env');
const { redactEmail } = require('../utils/redact');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { sendMail } = require('./emailTransport');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { wrapEmailHtml } = require('./email/emailLayout');

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildLoginUrl = (token) => {
  const baseUrl = String(ADMIN_FRONTEND_URL || '').replace(/\/$/, '');
  return `${baseUrl}/reset-password?token=${token}`;
};

const buildAdminWelcomeText = ({ user, token }) => {
  const fullName = String(user?.full_name || 'Administrador').trim();
  const resetUrl = buildLoginUrl(token);

  return [
    `Hola, ${fullName}.`,
    '',
    'Tu cuenta en IdentifiKte fue creada exitosamente.',
    '',
    'Para activar tu cuenta y configurar tu contraseña de acceso, por favor hacé clic en el siguiente enlace:',
    resetUrl,
    '',
    'Por seguridad, este enlace es de un solo uso y expirará pronto.',
    '',
    '¿Necesitás ayuda? Respondé este correo o escribinos a soporte@identifikte.app'
  ].join('\n');
};

const buildAdminWelcomeHtml = ({ user, token }) => {
  const fullName = escapeHtml(user?.full_name || 'Administrador');
  const userEmail = escapeHtml(user?.email || '');
  const resetUrl = escapeHtml(buildLoginUrl(token));

  const content = `
    <!-- Email Title -->
    <h2 style="margin:0 0 24px 0; font-size:24px; font-weight:700; color:#F5F7F6; letter-spacing:-0.5px;">
      ¡Te damos la bienvenida a IdentifiKte!
    </h2>
    
    <!-- Email Body -->
    <p style="margin:0 0 16px 0; font-size:16px; line-height:24px; color:#A7AFAC;">
      Hola, ${fullName}.
    </p>
    <p style="margin:0 0 32px 0; font-size:16px; line-height:24px; color:#A7AFAC;">
      Tu cuenta ha sido creada exitosamente. Para activarla, necesitamos que configures tu contraseña de acceso.
    </p>
    
    <!-- Credentials Box -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#121416; border:1px solid #30383A; border-radius:12px; margin-bottom:32px;">
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 4px 0; font-size:13px; color:#747D79; text-transform:uppercase; letter-spacing:0.05em; font-weight:600;">Usuario / Email</p>
          <p style="margin:0; font-size:16px; font-weight:600; color:#F5F7F6;">${userEmail}</p>
        </td>
      </tr>
    </table>
    
    <!-- CTA Button (table-based for email client compatibility) -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 32px 0;">
      <tr>
        <td align="left">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="background-color:#22B982; border-radius:8px;">
                <a href="${resetUrl}" style="display:inline-block; background-color:#22B982; color:#07110D; font-size:16px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:8px; mso-padding-alt:0; text-align:center;">
                  Configurar Contraseña
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    <!-- Secondary Info -->
    <p style="margin:0; font-size:14px; line-height:20px; color:#747D79;">
      Si tenés algún problema para ingresar o no solicitaste esta cuenta, por favor respondé a este correo para que podamos ayudarte.
    </p>
  `;

  return wrapEmailHtml({
    title: 'Tu cuenta en IdentifiKte',
    preheader: 'Tu cuenta fue creada exitosamente. Configurá tu contraseña para ingresar.',
    content
  });
};

const sendAdminWelcomeEmail = async ({ user, token }) => {
  const emailTo = String(user?.email || '').trim();
  if (!emailTo) {
    throw new AppError('El usuario no tiene email', 400, 'ADMIN_WELCOME_EMAIL_REQUIRED');
  }

  const info = await sendMail({
    to: emailTo,
    subject: 'Tu cuenta en IdentifiKte',
    text: buildAdminWelcomeText({ user, token }),
    html: buildAdminWelcomeHtml({ user, token }),
  });

  logger.info(
    {
      userId: user?.id,
      email: redactEmail(emailTo),
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
    },
    'Admin welcome email sent'
  );

  return info;
};

const queueAdminWelcomeEmail = async (payload, { client, correlationId } = {}) => {
  const emailTo = String(payload?.user?.email || '').trim();

  if (!emailTo) {
    throw new AppError('El usuario no tiene email para encolar el correo de bienvenida', 400, 'ADMIN_WELCOME_EMAIL_REQUIRED');
  }

  const job = await enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.ADMIN_WELCOME,
    recipientEmail: emailTo,
    payload,
    correlationId,
  });

  logger.info(
    {
      jobId: job.id,
      userId: payload?.user?.id,
      email: redactEmail(emailTo),
    },
    'Admin welcome email queued'
  );

  return job;
};

module.exports = {
  sendAdminWelcomeEmail,
  queueAdminWelcomeEmail,
  buildAdminWelcomeHtml,
  buildAdminWelcomeText,
};
