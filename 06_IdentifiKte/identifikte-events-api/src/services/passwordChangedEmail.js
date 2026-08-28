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
    `Hola, ${fullName}.`,
    '',
    'Te informamos que la contraseña de tu cuenta en IdentifiKte fue modificada con éxito.',
    'Por tu seguridad, hemos cerrado todas tus otras sesiones activas en otros dispositivos.',
    '',
    'Si realizaste este cambio, no necesitas hacer nada más.',
    '',
    '¿No fuiste vos?',
    'Si no autorizaste este cambio, por favor ingresa a la plataforma y restablece tu contraseña inmediatamente:',
    loginUrl,
    '',
    '¿Necesitás ayuda? Respondé este correo o escribinos a soporte@identifikte.app'
  ].join('\n');
};

const buildPasswordChangedHtml = ({ user }) => {
  const fullName = escapeHtml(user?.full_name || 'usuario');
  const loginUrl = escapeHtml(String(FRONTEND_URL || '').replace(/\/$/, '') + '/login');

  const content = `
    <!-- Email Title -->
    <h2 style="margin:0 0 24px 0; font-size:24px; font-weight:700; color:#F5F7F6; letter-spacing:-0.5px;">
      Contraseña actualizada
    </h2>
    
    <!-- Email Body -->
    <p style="margin:0 0 16px 0; font-size:16px; line-height:24px; color:#A7AFAC;">
      Hola, ${fullName}.
    </p>
    <p style="margin:0 0 16px 0; font-size:16px; line-height:24px; color:#A7AFAC;">
      Te informamos que la contraseña de tu cuenta en IdentifiKte ha sido modificada con éxito.
    </p>
    <p style="margin:0 0 32px 0; font-size:16px; line-height:24px; color:#A7AFAC;">
      Por tu seguridad, hemos cerrado todas tus otras sesiones activas en otros dispositivos.
    </p>
    
    <!-- Success Alert -->
    <div style="margin:0 0 32px 0; padding:16px; background-color:#121416; border-radius:8px; border:1px solid #22B982;">
      <p style="margin:0; font-size:14px; font-weight:500; color:#22B982; line-height:20px;">
        Si realizaste este cambio, no necesitas hacer nada más.
      </p>
    </div>
    
    <!-- Security Info -->
    <p style="margin:0 0 8px 0; font-size:14px; font-weight:600; color:#A7AFAC;">
      ¿No fuiste vos?
    </p>
    <p style="margin:0 0 24px 0; font-size:14px; line-height:20px; color:#747D79;">
      Si no autorizaste este cambio, por favor ingresa a la plataforma y restablece tu contraseña inmediatamente.
    </p>
    
    <!-- CTA Button -->
    <div style="margin:0;">
      <a href="${loginUrl}" class="btn" style="display:inline-block; background-color:#22B982; color:#07110D; font-size:15px; font-weight:600; text-decoration:none; padding:10px 20px; border-radius:8px;">
        Ir a IdentifiKte
      </a>
    </div>
  `;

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
    systemSender: true,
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
