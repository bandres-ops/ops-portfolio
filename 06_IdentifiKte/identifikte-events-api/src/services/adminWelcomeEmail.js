const { FRONTEND_URL } = require('../config/env');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { sendMail } = require('./emailTransport');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');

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
    `Hola ${fullName},`,
    '',
    'Tu cuenta de administrador en IdentifiKte Events fue creada exitosamente.',
    '',
    'Tus credenciales de acceso son:',
    `  Email:      ${user.email}`,
    `  Contraseña: ${temporaryPassword}`,
    '',
    'Ingresá al panel desde:',
    loginUrl,
    '',
    'Por seguridad, te recomendamos cambiar la contraseña después de tu primer inicio de sesión.',
    'Si tenés algún problema para acceder, contactá al SuperAdmin.',
  ].join('\n');
};

const buildAdminWelcomeHtml = ({ user, temporaryPassword }) => {
  const fullName = escapeHtml(user?.full_name || 'Administrador');
  const emailSafe = escapeHtml(user?.email || '');
  const passwordSafe = escapeHtml(temporaryPassword || '');
  const loginUrl = escapeHtml(buildLoginUrl());

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Bienvenido a IdentifiKte Events</title>
  </head>
  <body style="margin:0; padding:0; background:#f3f4f6; font-family:Arial,Helvetica,sans-serif; color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f4f6; width:100%;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="640" cellspacing="0" cellpadding="0" border="0" style="width:640px; max-width:640px;">
            <tr>
              <td style="background:linear-gradient(135deg,#0f172a 0%,#1f2937 100%); border-radius:24px 24px 0 0; padding:28px 32px; color:#fff;">
                <div style="font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#9ca3af;">IdentifiKte Events</div>
                <div style="font-size:34px; line-height:1.1; font-weight:700; margin-top:8px;">¡Bienvenido al panel!</div>
                <div style="margin-top:10px; font-size:16px; line-height:1.5; color:#d1d5db;">Hola ${fullName}, tu cuenta de administrador fue creada exitosamente.</div>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff; padding:32px; border-radius:0 0 24px 24px; box-shadow:0 20px 40px rgba(15,23,42,0.12);">
                <div style="font-size:15px; line-height:1.7; color:#374151; margin-bottom:24px;">
                  Estas son tus credenciales de acceso al panel de administración:
                </div>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:20px; margin-bottom:28px;">
                  <tr>
                    <td style="padding:8px 16px;">
                      <div style="font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:0.08em;">Email</div>
                      <div style="font-size:16px; font-weight:600; color:#111827; margin-top:2px;">${emailSafe}</div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:8px 16px; border-top:1px solid #e2e8f0;">
                      <div style="font-size:12px; color:#6b7280; text-transform:uppercase; letter-spacing:0.08em;">Contraseña temporal</div>
                      <div style="font-size:16px; font-weight:600; color:#111827; margin-top:2px; font-family:monospace;">${passwordSafe}</div>
                    </td>
                  </tr>
                </table>
                <div style="margin:28px 0;">
                  <a href="${loginUrl}" style="display:inline-block; background:#2563eb; color:#fff; text-decoration:none; padding:14px 22px; border-radius:10px; font-weight:700;">Ingresar al panel</a>
                </div>
                <div style="margin-top:20px; font-size:13px; line-height:1.6; color:#6b7280;">
                  Por seguridad, te recomendamos cambiar tu contraseña después del primer inicio de sesión.<br />
                  Si tenés algún inconveniente, contactá al SuperAdmin de tu plataforma.
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
};

const sendAdminWelcomeEmail = async ({ user, temporaryPassword }) => {
  const emailTo = String(user?.email || '').trim();
  if (!emailTo) {
    throw new AppError('El usuario no tiene email', 400, 'ADMIN_WELCOME_EMAIL_REQUIRED');
  }

  const info = await sendMail({
    to: emailTo,
    subject: 'Tu cuenta de administrador en IdentifiKte Events',
    text: buildAdminWelcomeText({ user, temporaryPassword }),
    html: buildAdminWelcomeHtml({ user, temporaryPassword }),
  });

  logger.info(
    {
      userId: user?.id,
      email: emailTo,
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
      email: emailTo,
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
