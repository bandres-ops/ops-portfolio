const { FRONTEND_URL } = require('../config/env');
const { sendMail } = require('./emailTransport');
const { wrapEmailHtml } = require('./email/emailLayout');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { logger } = require('../config/logger');
const { encrypt } = require('./cryptoService');

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const buildMagicLink = (token) => {
  const baseUrl = String(FRONTEND_URL || '').replace(/\/$/, '');
  return `${baseUrl}/magic-login?token=${encodeURIComponent(token)}`;
};

const buildMagicLinkText = ({ attendee, token }) => {
  const fullName = String(attendee?.full_name || 'Asistente').trim();
  const magicLink = buildMagicLink(token);

  return [
    `Hola, ${fullName}.`,
    '',
    'Recibimos una solicitud para acceder a tu cuenta de IdentifiKte (Asistente).',
    '',
    'Abrí este enlace mágico para iniciar sesión automáticamente:',
    magicLink,
    '',
    'Este enlace vence en 15 minutos y solo puede usarse una vez.',
    '',
    'Seguridad: Si no solicitaste este acceso, podés ignorar este correo. Tu cuenta sigue segura.',
    '',
    '¿Necesitás ayuda? Respondé este correo o escribinos a soporte@identifikte.app'
  ].join('\n');
};

const buildMagicLinkHtml = ({ attendee, token }) => {
  const fullName = escapeHtml(attendee?.full_name || 'Asistente');
  const magicLink = escapeHtml(buildMagicLink(token));

  const content = `
    <!-- Email Title -->
    <h2 style="margin:0 0 24px 0; font-size:24px; font-weight:700; color:#F5F7F6; letter-spacing:-0.5px;">
      Iniciá sesión en IdentifiKte
    </h2>

    <!-- Greeting -->
    <p style="margin:0 0 16px 0; font-size:16px; line-height:24px; color:#A7B1AE;">
      Hola, <strong>${fullName}</strong>.
    </p>

    <!-- Main Message -->
    <p style="margin:0 0 24px 0; font-size:16px; line-height:24px; color:#A7B1AE;">
      Hacé clic en el siguiente botón para acceder a tu cuenta (tus entradas y saldo) de forma segura. Este enlace mágico vence en <strong>15 minutos</strong> y solo puede usarse una vez.
    </p>

    <!-- Call to Action -->
    <div style="margin:32px 0; text-align:center;">
      <a href="${magicLink}"
         style="display:inline-block; padding:16px 32px; background-color:#32D583; color:#0A0E0C; font-size:16px; font-weight:600; text-decoration:none; border-radius:12px;">
        Iniciar Sesión Automáticamente
      </a>
    </div>

    <!-- Fallback Link -->
    <p style="margin:0 0 24px 0; font-size:14px; line-height:20px; color:#788581;">
      Si el botón no funciona, copiá y pegá este enlace en tu navegador:<br>
      <a href="${magicLink}" style="color:#32D583; text-decoration:underline; word-break:break-all;">
        ${magicLink}
      </a>
    </p>

    <div style="margin:32px 0 0 0; padding-top:24px; border-top:1px solid #1E2522;">
      <p style="margin:0; font-size:14px; line-height:20px; color:#788581;">
        Si no solicitaste este acceso, podés ignorar y eliminar este correo. Tu cuenta está segura.
      </p>
    </div>
  `;

  return wrapEmailHtml({
    content,
    preheader: 'Iniciá sesión en tu cuenta de IdentifiKte con un solo clic.', 
    hideFooter: false 
  });
};

const sendMagicLinkEmail = async (attendee, token, options = {}) => {
  const { queueJob = true, client = null, correlationId = null } = options;

  if (!attendee?.email || !token) {
    throw new Error('Faltan datos para enviar el email de Magic Link (email o token)');
  }

  const payload = {
    to: attendee.email.trim().toLowerCase(),
    subject: 'IdentifiKte - Acceso Mágico a tu cuenta',
    text: buildMagicLinkText({ attendee, token }),
    html: buildMagicLinkHtml({ attendee, token }),
    category: 'magic_link',
  };

  if (queueJob) {
    if (!client) {
      throw new Error('Se requiere client para encolar el email en una transaccion');
    }
    
    return enqueueEmailJob({
      client,
      jobType: EMAIL_JOB_TYPES.MAGIC_LINK,
      recipientEmail: attendee.email.trim().toLowerCase(),
      payload: {
        attendee: { email: attendee.email.trim().toLowerCase(), full_name: attendee.full_name || '' },
        encryptedToken: encrypt(token),
      },
      correlationId: correlationId || 'N/A'
    });
  }

  try {
    const result = await sendMail({ ...payload, systemSender: true });
    logger.info({ email: attendee.email, correlationId }, 'Magic Link email enviado sincrónicamente');
    return result;
  } catch (error) {
    logger.error({ err: error, email: attendee.email, correlationId }, 'Error enviando Magic Link email sincrónicamente');
    throw error;
  }
};

module.exports = {
  sendMagicLinkEmail,
  buildMagicLinkText,
  buildMagicLinkHtml,
  buildMagicLink,
};
