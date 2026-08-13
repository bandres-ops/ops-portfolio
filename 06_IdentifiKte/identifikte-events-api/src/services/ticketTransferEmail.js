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
    <tr>
      <td style="background:#ffffff; border-radius:16px; padding:40px 32px; border:1px solid #e5e7eb;">
        <p style="margin:0 0 8px 0; font-size:12px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#6b7280;">Transferencia de Entrada</p>
        <h1 style="margin:0 0 24px 0; font-size:28px; font-weight:900; color:#111827; line-height:1.2;">
          Te enviaron una entrada 🎟️
        </h1>
        <p style="margin:0 0 16px 0; font-size:16px; color:#374151; line-height:1.6;">
          <strong>${escapeHtml(fromName || 'Alguien')}</strong> te ha transferido una entrada para:
        </p>

        <div style="background:#f9fafb; border-left:4px solid #22c55e; border-radius:8px; padding:20px 24px; margin:0 0 32px 0;">
          <p style="margin:0 0 4px 0; font-size:18px; font-weight:800; color:#111827;">${escapeHtml(eventName || 'Evento')}</p>
          ${eventDate ? `<p style="margin:0; font-size:14px; color:#6b7280;">${escapeHtml(eventDate)}</p>` : ''}
        </div>

        <p style="margin:0 0 24px 0; font-size:14px; color:#6b7280; line-height:1.6;">
          Para aceptar la entrada y que quede registrada en tu cuenta, hacé clic en el botón de abajo. El enlace expira en <strong>48 horas</strong>.
        </p>

        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 32px 0;">
          <tr>
            <td style="border-radius:12px; background:#22c55e;">
              <a href="${acceptUrl}" target="_blank" style="display:inline-block; padding:16px 32px; font-size:16px; font-weight:800; color:#0a0a0a; text-decoration:none; border-radius:12px; letter-spacing:-0.01em;">
                ✅ Aceptar Entrada
              </a>
            </td>
          </tr>
        </table>

        <p style="margin:0; font-size:12px; color:#9ca3af; line-height:1.5;">
          Si no esperabas esta transferencia, podés ignorar este correo. Nadie más puede usar este enlace.
        </p>
      </td>
    </tr>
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
