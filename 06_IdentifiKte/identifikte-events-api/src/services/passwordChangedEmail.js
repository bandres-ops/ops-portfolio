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

const buildPasswordChangedText = ({ user }) => {
  const fullName = String(user?.full_name || 'usuario').trim();
  const loginUrl = String(FRONTEND_URL || '').replace(/\/$/, '') + '/login';

  return [
    `Hola ${fullName},`,
    '',
    'Te informamos que la contraseña de tu cuenta en IdentifiKte Events fue modificada con éxito.',
    '',
    'Si realizaste este cambio, no necesitas hacer nada más.',
    'Si no fuiste vos, te recomendamos restablecer tu contraseña inmediatamente:',
    loginUrl,
    '',
    'Por tu seguridad, hemos cerrado todas tus otras sesiones activas.',
  ].join('\n');
};

const buildPasswordChangedHtml = ({ user }) => {
  const fullName = escapeHtml(user?.full_name || 'usuario');
  const loginUrl = escapeHtml(String(FRONTEND_URL || '').replace(/\/$/, '') + '/login');

  const content = `
            <tr>
              <td style="background:linear-gradient(135deg,#047857 0%,#064e3b 100%); border-radius:24px 24px 0 0; padding:28px 32px; color:#fff;">
                <div style="font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#a7f3d0;">Alerta de Seguridad</div>
                <div style="font-size:34px; line-height:1.1; font-weight:700; margin-top:8px;">Contraseña actualizada</div>
                <div style="margin-top:10px; font-size:16px; line-height:1.5; color:#d1fae5;">Hola ${fullName}, tu contraseña fue modificada con éxito.</div>
              </td>
            </tr>
            <tr>
              <td class="content" style="background:#ffffff; padding:32px; border-radius:0 0 24px 24px; box-shadow:0 20px 40px rgba(6,78,59,0.12);">
                <div style="font-size:15px; line-height:1.7; color:#374151;">
                  Te enviamos este correo para notificarte que la contraseña de tu cuenta en IdentifiKte Events ha sido modificada. Por tu seguridad, hemos cerrado todas tus otras sesiones activas en otros dispositivos.
                </div>
                <div style="margin:28px 0; background:#f0fdf4; border:1px solid #bbf7d0; padding:16px; border-radius:12px; color:#166534; font-size:14px; line-height:1.6;">
                  <strong>Si realizaste este cambio</strong>, no necesitas hacer nada más.
                </div>
                <div style="font-size:14px; line-height:1.6; color:#6b7280;">
                  <strong>¿No fuiste vos?</strong><br />
                  Si no autorizaste este cambio, por favor ingresa a la plataforma y restablece tu contraseña inmediatamente.
                </div>
                <div style="margin-top:20px;">
                  <a href="${loginUrl}" style="display:inline-block; background:#0f172a; color:#fff; text-decoration:none; padding:12px 20px; border-radius:10px; font-weight:700; font-size:14px;">Ir a IdentifiKte</a>
                </div>
              </td>
            </tr>`;

  return wrapEmailHtml({
    title: 'Contraseña actualizada',
    preheader: 'Te informamos que la contraseña de tu cuenta fue modificada con éxito.',
    content
  });
};

const sendPasswordChangedEmail = async ({ user }) => {
  const emailTo = String(user?.email || '').trim();
  if (!emailTo) {
    throw new AppError('El usuario no tiene email', 400, 'PASSWORD_CHANGED_EMAIL_REQUIRED');
  }

  const info = await sendMail({
    to: emailTo,
    subject: 'Contraseña actualizada en IdentifiKte Events',
    text: buildPasswordChangedText({ user }),
    html: buildPasswordChangedHtml({ user }),
  });

  logger.info(
    {
      userId: user?.id,
      email: redactEmail(emailTo),
      messageId: info.messageId,
    },
    'Password changed email sent'
  );

  return info;
};

const queuePasswordChangedEmail = async (payload, { client, correlationId } = {}) => {
  const emailTo = String(payload?.user?.email || '').trim();

  if (!emailTo) {
    throw new AppError('El usuario no tiene email para encolar el correo de alerta', 400, 'PASSWORD_CHANGED_EMAIL_REQUIRED');
  }

  const job = await enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.PASSWORD_CHANGED,
    recipientEmail: emailTo,
    payload,
    correlationId,
    organizationId: payload?.user?.organization_id || '00000000-0000-0000-0000-000000000001'
  });

  return job;
};

module.exports = {
  sendPasswordChangedEmail,
  queuePasswordChangedEmail,
  buildPasswordChangedHtml,
  buildPasswordChangedText,
};
