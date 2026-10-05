const { AppError } = require('../middleware/errorHandler');
const { sendMail } = require('./emailTransport');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { wrapEmailHtml } = require('./email/emailLayout');
const { encrypt } = require('./cryptoService');

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const buildEmailVerificationText = ({ fullName, verifyUrl }) => [
  `Hola, ${fullName || 'usuario'}.`,
  '',
  'Confirmá esta dirección de correo para completar el cambio en tu cuenta de IdentifiKte.',
  verifyUrl,
  '',
  'Este enlace vence en 24 horas. Si no solicitaste este cambio, ignorá este correo.',
].join('\n');

const buildEmailVerificationHtml = ({ fullName, verifyUrl }) => wrapEmailHtml({
  title: 'Confirmá tu correo',
  preheader: 'Confirmá la nueva dirección de correo de tu cuenta.',
  content: `
    <h2 style="margin:0 0 24px;font-size:24px;color:#F5F7F6;">Confirmá tu nuevo correo</h2>
    <p style="margin:0 0 20px;font-size:16px;line-height:24px;color:#A7AFAC;">Hola, ${escapeHtml(fullName || 'usuario')}.</p>
    <p style="margin:0 0 28px;font-size:16px;line-height:24px;color:#A7AFAC;">Para completar el cambio de correo de tu cuenta, confirmá esta dirección.</p>
    <a href="${escapeHtml(verifyUrl)}" style="display:inline-block;background:#22B982;color:#07110D;padding:12px 20px;border-radius:8px;font-weight:700;text-decoration:none;">Confirmar correo</a>
    <p style="margin:28px 0 0;font-size:13px;line-height:20px;color:#747D79;">El enlace vence en 24 horas. Si no solicitaste este cambio, ignorá este correo y revisá la alerta enviada a tu dirección actual.</p>
  `,
});

const sendEmailVerificationEmail = async (payload) => {
  const to = String(payload?.to || '').trim().toLowerCase();
  if (!to || !payload?.verifyUrl) throw new AppError('Faltan datos para verificar el correo', 400, 'EMAIL_VERIFICATION_DATA_REQUIRED');
  return sendMail({
    to,
    subject: 'Confirmá tu nuevo correo de IdentifiKte',
    text: buildEmailVerificationText(payload),
    html: buildEmailVerificationHtml(payload),
    systemSender: true,
  });
};

const queueEmailVerificationEmail = async ({ to, fullName, verifyUrl, organizationId }, { client, correlationId } = {}) => (
  enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.EMAIL_VERIFICATION,
    recipientEmail: to,
    payload: { to, fullName, encryptedVerifyUrl: encrypt(verifyUrl) },
    correlationId,
    organizationId: organizationId || '00000000-0000-0000-0000-000000000001',
  })
);

module.exports = { sendEmailVerificationEmail, queueEmailVerificationEmail, buildEmailVerificationText, buildEmailVerificationHtml };
