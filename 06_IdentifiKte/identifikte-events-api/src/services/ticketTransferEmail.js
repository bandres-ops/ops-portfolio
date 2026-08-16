const { FRONTEND_URL } = require('../config/env');
const { redactEmail } = require('../utils/redact');
const { sendMail } = require('./emailTransport');
const { wrapEmailHtml } = require('./email/emailLayout');
const { logger } = require('../config/logger');

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Send transfer invitation email to the recipient.
 * @param {{ toEmail, fromName, eventName, eventDate, transferToken }} payload
 */
const sendTicketTransferEmail = async (payload) => {
  const { toEmail, fromName, eventName, eventDate, transferToken } = payload;

  if (!toEmail || !transferToken) {
    logger.warn({ payload }, 'ticketTransferEmail: missing required fields');
    return;
  }

  const acceptUrl = `${FRONTEND_URL}/transfer/accept?token=${encodeURIComponent(transferToken)}`;

  const content = `
    <!-- Email Title -->
    <h2 style="margin:0 0 8px 0; font-size:24px; font-weight:700; color:#171717; letter-spacing:-0.5px;">
      Te enviaron una entrada 🎟️
    </h2>
    
    <!-- Email Body -->
    <p style="margin:0 0 24px 0; font-size:16px; line-height:24px; color:#404040;">
      <strong>${escapeHtml(fromName || 'Alguien')}</strong> te ha transferido una entrada para:
    </p>

    <!-- Event Info Box -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fafafa; border:1px solid #e5e5e5; border-radius:12px; margin-bottom:32px;">
      <tr>
        <td style="padding:16px 20px;">
          <p style="margin:0 0 4px 0; font-size:12px; color:#737373; text-transform:uppercase; letter-spacing:0.05em; font-weight:600;">Evento</p>
          <p style="margin:0 0 4px 0; font-size:18px; font-weight:700; color:#171717;">${escapeHtml(eventName || 'Evento')}</p>
          ${eventDate ? `<p style="margin:0; font-size:14px; color:#525252;">${escapeHtml(eventDate)}</p>` : ''}
        </td>
      </tr>
    </table>

    <!-- Action Text -->
    <p style="margin:0 0 24px 0; font-size:15px; line-height:22px; color:#404040;">
      Para aceptar la entrada y que quede registrada en tu cuenta, hacé clic en el botón de abajo. El enlace expira en <strong>48 horas</strong>.
    </p>

    <!-- CTA Button -->
    <div style="margin:0 0 32px 0;">
      <a href="${acceptUrl}" class="btn" style="display:inline-block; background-color:#8b5cf6; color:#ffffff; font-size:16px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:8px;">
        Aceptar Entrada
      </a>
    </div>

    <!-- Security Info -->
    <p style="margin:0; font-size:14px; line-height:20px; color:#737373;">
      <strong>Seguridad:</strong> Si no esperabas esta transferencia, podés ignorar este correo. Nadie más puede usar este enlace.
    </p>
  `;

  const html = wrapEmailHtml({
    title: `Entrada transferida: ${eventName || 'Evento'}`,
    preheader: `${fromName || 'Alguien'} te envió una entrada para ${eventName || 'un evento'}.`,
    content,
  });

  await sendMail({
    to: toEmail,
    subject: `🎟️ ${fromName || 'Alguien'} te envió una entrada para "${eventName || 'un evento'}"`,
    html,
  });

  logger.info({ toEmail: redactEmail(toEmail), eventName }, 'ticketTransferEmail: email sent');
};

module.exports = { sendTicketTransferEmail };
