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

const formatLocation = (location) => {
  if (!location) return 'Ubicacion a confirmar';
  if (typeof location === 'string') return location.trim() || 'Ubicacion a confirmar';
  if (typeof location === 'object') {
    const parts = [location.name, location.address, location.city, location.state]
      .map((value) => String(value || '').trim())
      .filter(Boolean);
    if (parts.length > 0) return parts.join(' | ');
  }
  return 'Ubicacion a confirmar';
};

const buildPendingPaymentText = ({ registration, event }) => {
  const eventName = String(event?.name || 'Tu evento').trim();
  const fullName = String(registration?.full_name || 'participante').trim();
  const frontendUrl = String(FRONTEND_URL || '').replace(/\/$/, '');
  const walletUrl = `${frontendUrl}/wallet`;

  return [
    `Hola, ${fullName}.`,
    '',
    `Tu reserva para ${eventName} está pendiente de pago.`,
    '',
    'Si abonaste en efectivo (Rapipago, PagoFácil) o realizaste una transferencia, tené en cuenta que la acreditación puede demorar hasta 48 horas hábiles.',
    '',
    'Podés seguir el estado de tu pago en la plataforma:',
    walletUrl,
    '',
    'En cuanto el pago figure como Aprobado, te enviaremos de forma automática un nuevo correo con tu código QR de acceso.',
    '',
    '¿Necesitás ayuda? Respondé este correo o escribinos a soporte@identifikte.app'
  ].join('\n');
};

const buildPendingPaymentHtml = ({ registration, event }) => {
  const eventName = escapeHtml(event?.name || 'Tu evento');
  const fullName = escapeHtml(registration?.full_name || 'participante');
  const eventLocation = escapeHtml(formatLocation(event?.location));
  const frontendUrl = String(FRONTEND_URL || '').replace(/\/$/, '');
  const walletUrl = escapeHtml(`${frontendUrl}/wallet`);

  const content = `
    <!-- Email Title -->
    <h2 style="margin:0 0 24px 0; font-size:24px; font-weight:700; color:#171717; letter-spacing:-0.5px;">
      Pago Pendiente
    </h2>
    
    <!-- Email Body -->
    <p style="margin:0 0 16px 0; font-size:16px; line-height:24px; color:#404040;">
      Hola, ${fullName}.
    </p>
    <p style="margin:0 0 16px 0; font-size:16px; line-height:24px; color:#404040;">
      Tenemos guardado tu lugar para <strong>${eventName}</strong> y estamos esperando la acreditación de tu pago.
    </p>
    
    <!-- Alert Box -->
    <div style="margin:0 0 32px 0; padding:16px; background-color:#fffbeb; border-radius:8px; border:1px solid #fde68a;">
      <p style="margin:0; font-size:14px; font-weight:500; color:#b45309; line-height:20px;">
        Si abonaste en efectivo (Rapipago, PagoFácil) o transferencia, tené en cuenta que la acreditación puede demorar hasta 48 horas hábiles.
      </p>
    </div>
    
    <!-- Event Details Box -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fafafa; border:1px solid #e5e5e5; border-radius:12px; margin-bottom:32px;">
      <tr>
        <td style="padding:16px 20px;">
          <p style="margin:0 0 4px 0; font-size:12px; color:#737373; text-transform:uppercase; letter-spacing:0.05em; font-weight:600;">Evento</p>
          <p style="margin:0 0 4px 0; font-size:16px; font-weight:600; color:#171717;">${eventName}</p>
          <p style="margin:0; font-size:14px; color:#525252;">${eventLocation}</p>
        </td>
      </tr>
    </table>
    
    <!-- CTA Button -->
    <div style="margin:0 0 32px 0;">
      <a href="${walletUrl}" class="btn" style="display:inline-block; background-color:#8b5cf6; color:#ffffff; font-size:16px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:8px;">
        Seguir estado del pago
      </a>
    </div>
    
    <!-- Secondary Info -->
    <p style="margin:0; font-size:14px; line-height:20px; color:#737373;">
      En cuanto el pago figure como <strong>Aprobado</strong>, te enviaremos automáticamente un nuevo correo con tu código QR de acceso.
    </p>
  `;

  return wrapEmailHtml({
    title: 'Tu pago está pendiente',
    preheader: `Tu lugar para ${eventName} está reservado. Estamos esperando la acreditación del pago.`,
    content
  });
};

const sendPendingPaymentEmail = async ({ registration, event }) => {
  const emailTo = String(registration?.email || '').trim();
  if (!emailTo) {
    throw new AppError('El usuario no tiene email', 400, 'PENDING_PAYMENT_EMAIL_REQUIRED');
  }

  const info = await sendMail({
    to: emailTo,
    subject: `Tu pago para ${String(event?.name || 'el evento').trim()} está pendiente`,
    text: buildPendingPaymentText({ registration, event }),
    html: buildPendingPaymentHtml({ registration, event }),
  });

  logger.info(
    {
      registrationId: registration?.id,
      email: redactEmail(emailTo),
      messageId: info.messageId,
    },
    'Pending payment email sent'
  );

  return info;
};

const queuePendingPaymentEmail = async (payload, { client, correlationId } = {}) => {
  const emailTo = String(payload?.registration?.email || '').trim();

  if (!emailTo) {
    throw new AppError('El usuario no tiene email para encolar el aviso', 400, 'PENDING_PAYMENT_EMAIL_REQUIRED');
  }

  const organizationId = payload?.event?.organization_id || payload?.registration?.organization_id;

  const job = await enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.PENDING_PAYMENT,
    recipientEmail: emailTo,
    payload,
    correlationId,
    organizationId,
  });

  return job;
};

module.exports = {
  sendPendingPaymentEmail,
  queuePendingPaymentEmail,
  buildPendingPaymentHtml,
  buildPendingPaymentText,
};
