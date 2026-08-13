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
    `Hola ${fullName},`,
    '',
    `Tu registro para ${eventName} está en estado pendiente.`,
    '',
    'Si elegiste pagar en efectivo (Rapipago, PagoFácil) o transferencia, te recordamos que tu entrada se emitirá una vez que se acredite el pago.',
    'Tené en cuenta que esto puede demorar hasta 48 horas hábiles dependiendo del medio de pago.',
    '',
    'Podés seguir el estado de tu pago en la plataforma:',
    walletUrl,
    '',
    'Una vez que el pago se apruebe, recibirás otro correo con tu código QR de acceso.',
  ].join('\n');
};

const buildPendingPaymentHtml = ({ registration, event }) => {
  const eventName = escapeHtml(event?.name || 'Tu evento');
  const fullName = escapeHtml(registration?.full_name || 'participante');
  const eventLocation = escapeHtml(formatLocation(event?.location));
  const frontendUrl = String(FRONTEND_URL || '').replace(/\/$/, '');
  const walletUrl = escapeHtml(`${frontendUrl}/wallet`);

  const content = `
            <tr>
              <td style="background:linear-gradient(135deg,#d97706 0%,#b45309 100%); border-radius:24px 24px 0 0; padding:28px 32px; color:#fff;">
                <div style="font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#fde68a;">Reserva Confirmada</div>
                <div style="font-size:34px; line-height:1.1; font-weight:700; margin-top:8px;">Pago Pendiente</div>
                <div style="margin-top:10px; font-size:16px; line-height:1.5; color:#fef3c7;">Hola ${fullName}, tenemos guardado tu lugar para <strong style="color:#fff;">${eventName}</strong>.</div>
              </td>
            </tr>
            <tr>
              <td class="content" style="background:#ffffff; padding:32px; border-radius:0 0 24px 24px; box-shadow:0 20px 40px rgba(180,83,9,0.12);">
                <div style="font-size:15px; line-height:1.7; color:#374151;">
                  Estamos esperando la acreditación de tu pago. Si abonaste en efectivo (Rapipago, PagoFácil) o realizaste una transferencia, <strong>tené en cuenta que la acreditación puede demorar hasta 48 horas hábiles</strong>.
                </div>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px; border:1px solid #e5e7eb; border-radius:20px; background:#f9fafb;">
                  <tr>
                    <td style="padding:20px;">
                      <div style="font-size:12px; text-transform:uppercase; letter-spacing:0.08em; color:#6b7280;">Evento</div>
                      <div style="font-size:18px; font-weight:700; color:#111827; margin-top:4px;">${eventName}</div>
                      <div style="font-size:14px; margin-top:6px; color:#4b5563;">${eventLocation}</div>
                    </td>
                  </tr>
                </table>
                <div style="margin:28px 0;">
                  <a href="${walletUrl}" style="display:inline-block; background:#d97706; color:#fff; text-decoration:none; padding:14px 22px; border-radius:10px; font-weight:700;">Seguir estado del pago</a>
                </div>
                <div style="font-size:14px; line-height:1.6; color:#6b7280;">
                  En cuanto el pago figure como <strong>Aprobado</strong>, te enviaremos de forma automática un nuevo correo con tu código QR de acceso.
                </div>
              </td>
            </tr>`;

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
