const { FRONTEND_URL } = require('../config/env');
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

const buildLoginUrl = () => {
  const baseUrl = String(FRONTEND_URL || '').replace(/\/$/, '');
  return `${baseUrl}/login`;
};

const buildAdminWelcomeText = ({ user, temporaryPassword }) => {
  const fullName = String(user?.full_name || 'Administrador').trim();
  const loginUrl = buildLoginUrl();

  return [
    `Hola, ${fullName}.`,
    '',
    'Tu cuenta de administrador en IdentifiKte fue creada exitosamente.',
    '',
    'Tus credenciales de acceso son:',
    `  Email:      ${user.email}`,
    `  Contraseña: ${temporaryPassword}`,
    '',
    'Ingresá al panel desde:',
    loginUrl,
    '',
    'Por seguridad, te recomendamos cambiar la contraseña después de tu primer inicio de sesión.',
    '',
    '¿Necesitás ayuda? Respondé este correo o escribinos a soporte@identifikte.app'
  ].join('\n');
};

const buildAdminWelcomeHtml = ({ user, temporaryPassword }) => {
  const fullName = escapeHtml(user?.full_name || 'Administrador');
  const userEmail = escapeHtml(user?.email || '');
  const temporaryPasswordSafe = escapeHtml(temporaryPassword || '');
  const loginUrl = escapeHtml(buildLoginUrl());

  const content = `
    <!-- Email Title -->
    <h2 style="margin:0 0 24px 0; font-size:24px; font-weight:700; color:#171717; letter-spacing:-0.5px;">
      ¡Te damos la bienvenida a IdentifiKte!
    </h2>
    
    <!-- Email Body -->
    <p style="margin:0 0 16px 0; font-size:16px; line-height:24px; color:#404040;">
      Hola, ${fullName}.
    </p>
    <p style="margin:0 0 32px 0; font-size:16px; line-height:24px; color:#404040;">
      Tu cuenta de administrador ha sido creada exitosamente. A continuación, te compartimos tus credenciales de acceso para que puedas ingresar al panel de control.
    </p>
    
    <!-- Credentials Box -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fafafa; border:1px solid #e5e5e5; border-radius:12px; margin-bottom:32px;">
      <tr>
        <td style="padding:24px;">
          <p style="margin:0 0 4px 0; font-size:13px; color:#525252; text-transform:uppercase; letter-spacing:0.05em; font-weight:600;">Usuario / Email</p>
          <p style="margin:0 0 16px 0; font-size:16px; font-weight:600; color:#171717;">${userEmail}</p>
          
          <p style="margin:0 0 4px 0; font-size:13px; color:#525252; text-transform:uppercase; letter-spacing:0.05em; font-weight:600;">Contraseña Temporal</p>
          <p style="margin:0; font-size:18px; font-family:monospace; font-weight:700; color:#171717; letter-spacing:0.05em;">${temporaryPasswordSafe}</p>
        </td>
      </tr>
    </table>
    
    <!-- Alert Box -->
    <div style="margin:0 0 32px 0; padding:16px; background-color:#fffbeb; border-radius:8px; border:1px solid #fde68a;">
      <p style="margin:0; font-size:14px; font-weight:500; color:#b45309; line-height:20px;">
        Por razones de seguridad, te pedimos que cambies esta contraseña temporal la primera vez que inicies sesión.
      </p>
    </div>
    
    <!-- CTA Button -->
    <div style="margin:0 0 32px 0;">
      <a href="${loginUrl}" class="btn" style="display:inline-block; background-color:#8b5cf6; color:#ffffff; font-size:16px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:8px;">
        Ingresar al Panel
      </a>
    </div>
    
    <!-- Secondary Info -->
    <p style="margin:0; font-size:14px; line-height:20px; color:#737373;">
      Si tenés algún problema para ingresar o no solicitaste esta cuenta, por favor respondé a este correo para que podamos ayudarte.
    </p>
  `;

  return wrapEmailHtml({
    title: 'Tu cuenta en IdentifiKte',
    preheader: 'Tu cuenta de administrador fue creada exitosamente. Adentro están tus credenciales de acceso.',
    content
  });
};

const sendAdminWelcomeEmail = async ({ user, temporaryPassword }) => {
  const emailTo = String(user?.email || '').trim();
  if (!emailTo) {
    throw new AppError('El usuario no tiene email', 400, 'ADMIN_WELCOME_EMAIL_REQUIRED');
  }

  const info = await sendMail({
    to: emailTo,
    subject: 'Tu cuenta de administrador en IdentifiKte',
    text: buildAdminWelcomeText({ user, temporaryPassword }),
    html: buildAdminWelcomeHtml({ user, temporaryPassword }),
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
