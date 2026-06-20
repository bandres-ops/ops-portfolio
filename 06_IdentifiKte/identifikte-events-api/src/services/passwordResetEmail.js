const nodemailer = require('nodemailer');
const { FRONTEND_URL, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = require('../config/env');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');

let cachedTransporter = null;

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getMailerConfig = () => {
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !SMTP_FROM) {
    return null;
  }

  return {
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
    from: SMTP_FROM,
  };
};

const getTransporter = () => {
  const config = getMailerConfig();
  if (!config) {
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.auth,
    });
  }

  return {
    transporter: cachedTransporter,
    from: config.from,
  };
};

const buildResetLink = (token) => {
  const baseUrl = String(FRONTEND_URL || '').replace(/\/$/, '');
  return `${baseUrl}/reset-password/${encodeURIComponent(token)}`;
};

const buildPasswordResetText = ({ user, token }) => {
  const fullName = String(user?.full_name || 'usuario').trim();
  const resetLink = buildResetLink(token);

  return [
    `Hola ${fullName},`,
    '',
    'Recibimos una solicitud para restablecer tu contraseña.',
    'Si fuiste vos, abrí este enlace para crear una nueva contraseña:',
    resetLink,
    '',
    'Este enlace vence en 30 minutos.',
    'Si no pediste este cambio, podés ignorar este mensaje.',
  ].join('\n');
};

const buildPasswordResetHtml = ({ user, token }) => {
  const fullName = escapeHtml(user?.full_name || 'usuario');
  const resetLink = escapeHtml(buildResetLink(token));

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Restablecer tu contraseña</title>
  </head>
  <body style="margin:0; padding:0; background:#f3f4f6; font-family:Arial,Helvetica,sans-serif; color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f4f6; width:100%;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="640" cellspacing="0" cellpadding="0" border="0" style="width:640px; max-width:640px;">
            <tr>
              <td style="background:linear-gradient(135deg,#0f172a 0%,#1f2937 100%); border-radius:24px 24px 0 0; padding:28px 32px; color:#fff;">
                <div style="font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#9ca3af;">IdentifiKte Events</div>
                <div style="font-size:34px; line-height:1.1; font-weight:700; margin-top:8px;">Restablecer contraseña</div>
                <div style="margin-top:10px; font-size:16px; line-height:1.5; color:#d1d5db;">Hola ${fullName}, recibimos una solicitud para crear una nueva contraseña.</div>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff; padding:32px; border-radius:0 0 24px 24px; box-shadow:0 20px 40px rgba(15,23,42,0.12);">
                <div style="font-size:15px; line-height:1.7; color:#374151;">
                  Usá este enlace para continuar. Vence en 30 minutos y solo puede usarse una vez.
                </div>
                <div style="margin:28px 0;">
                  <a href="${resetLink}" style="display:inline-block; background:#2563eb; color:#fff; text-decoration:none; padding:14px 22px; border-radius:10px; font-weight:700;">Crear nueva contraseña</a>
                </div>
                <div style="font-size:13px; line-height:1.6; color:#6b7280; word-break:break-all;">
                  Si el botón no funciona, copiá y pegá este enlace en tu navegador:<br />
                  ${resetLink}
                </div>
                <div style="margin-top:24px; font-size:13px; line-height:1.6; color:#6b7280;">
                  Si no pediste este cambio, podés ignorar este email.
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

const sendPasswordResetEmail = async ({ user, token }) => {
  const transporterConfig = getTransporter();
  if (!transporterConfig) {
    throw new AppError('SMTP no configurado en el servidor', 503, 'SMTP_NOT_CONFIGURED');
  }

  const emailTo = String(user?.email || '').trim();
  if (!emailTo) {
    throw new AppError('El usuario no tiene email', 400, 'PASSWORD_RESET_EMAIL_REQUIRED');
  }

  const info = await transporterConfig.transporter.sendMail({
    from: transporterConfig.from,
    to: emailTo,
    subject: 'Restablecer tu contraseña en IdentifiKte Events',
    text: buildPasswordResetText({ user, token }),
    html: buildPasswordResetHtml({ user, token }),
  });

  logger.info(
    {
      userId: user?.id,
      email: emailTo,
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
    },
    'Password reset email sent'
  );

  return info;
};

const queuePasswordResetEmail = (payload) => {
  void sendPasswordResetEmail(payload).catch((err) => {
    const context = {
      userId: payload?.user?.id,
      email: payload?.user?.email,
      code: err?.code || 'SMTP_SEND_FAILED',
    };

    if (err?.code === 'SMTP_NOT_CONFIGURED') {
      logger.warn(context, 'Password reset email skipped because SMTP is not configured');
      return;
    }

    logger.error({ ...context, err }, 'Password reset email delivery failed');
  });
};

module.exports = {
  sendPasswordResetEmail,
  queuePasswordResetEmail,
  buildPasswordResetHtml,
  buildPasswordResetText,
};
