const { FRONTEND_URL } = require('../config/env');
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

const formatDateRange = (startDate, endDate) => {
  const dates = [startDate]
    .map((value) => {
      if (!value) return null;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return null;
      return date.toLocaleString('es-AR', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    })
    .filter(Boolean);

  if (dates.length === 0) return 'Fecha a confirmar';
  return dates[0];
};

const formatLocation = (location) => {
  if (!location) return 'Ubicación a confirmar';
  if (typeof location === 'string') return escapeHtml(location);
  return escapeHtml(location.name || location.address || 'Ubicación a confirmar');
};

const sendEventReminderEmail = async (payload) => {
  const { recipientEmail, eventName, startDate, endDate, location, reminderType, registrationId, _correlationId, emailBrand } = payload;
  const correlationId = _correlationId || `reminder-${registrationId}-${Date.now()}`;
  const requestLogger = logger.child({ correlation_id: correlationId });

  if (!recipientEmail || !eventName) {
    throw new AppError('Email and event name are required', 400);
  }

  try {
    const formattedDate = formatDateRange(startDate, endDate);
    const formattedLocation = formatLocation(location);
    const walletLink = `${FRONTEND_URL}/wallet`;
    
    let timeText = reminderType === '24h' ? 'es mañana' : 'empieza en 2 horas';
    let subjectTimeText = reminderType === '24h' ? 'mañana' : 'en 2 horas';

    const innerHtml = `
      <!-- Email Title -->
      <h2 style="margin:0 0 24px 0; font-size:24px; font-weight:700; color:#F5F7F6; letter-spacing:-0.5px;">
        ¡Tu evento ${timeText}!
      </h2>
      
      <!-- Email Body -->
      <p style="margin:0 0 32px 0; font-size:16px; line-height:24px; color:#A7AFAC;">
        Hola, te recordamos que tu evento <strong>${escapeHtml(eventName)}</strong> está muy cerca. Preparate para disfrutarlo al máximo.
      </p>

      <!-- Event Details Box -->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#121416; border:1px solid #30383A; border-radius:12px; margin-bottom:32px;">
        <tr>
          <td style="padding:16px 20px;">
            <h3 style="margin:0 0 12px 0; font-size:14px; color:#F5F7F6; text-transform:uppercase; letter-spacing:0.05em; font-weight:700;">Detalles del Evento</h3>
            
            <p style="margin:0 0 8px 0; font-size:14px; line-height:20px; color:#A7AFAC;">
              <strong style="color:#F5F7F6;">📅 Fecha:</strong> ${formattedDate}
            </p>
            <p style="margin:0; font-size:14px; line-height:20px; color:#A7AFAC;">
              <strong style="color:#F5F7F6;">📍 Ubicación:</strong> ${formattedLocation}
            </p>
          </td>
        </tr>
      </table>

      <!-- CTA Button -->
      <div style="margin:0 0 32px 0; text-align:center;">
        <p style="margin:0 0 16px 0; font-size:15px; color:#747D79;">
          Recordá llevar tu entrada digital (Código QR) en tu celular para ingresar.
        </p>
        <a href="${walletLink}" class="btn" style="display:inline-block; background-color:#22B982; color:#07110D; font-size:16px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:8px;">
          Ver mi entrada
        </a>
      </div>
    `;

    const finalHtml = wrapEmailHtml({
      title: `¡Tu evento ${timeText}!`,
      preheader: `Recordatorio: ${eventName} ${timeText}`,
      content: innerHtml,
      emailBrand
    });

    const info = await sendMail({
      to: recipientEmail,
      subject: `Recordatorio: ${eventName} es ${subjectTimeText}`,
      html: finalHtml,
      text: [
        `Recordatorio: ${eventName} es ${subjectTimeText}.`,
        '',
        `Fecha: ${formattedDate}`,
        `Ubicación: ${formattedLocation}`,
        '',
        `Ingresá a tu cuenta para ver tu entrada: ${walletLink}`
      ].join('\n')
    });

    requestLogger.info({ messageId: info.messageId, email: recipientEmail, reminderType }, 'Event reminder email sent successfully');
    return info;
  } catch (error) {
    requestLogger.error({ err: error, email: recipientEmail }, 'Failed to send event reminder email');
    throw error;
  }
};

const queueEventReminderEmail = async ({
  client,
  recipientEmail,
  eventName,
  startDate,
  endDate,
  location,
  reminderType,
  registrationId,
  correlationId,
}) => {
  return enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.EVENT_REMINDER,
    recipientEmail,
    payload: {
      recipientEmail,
      eventName,
      startDate,
      endDate,
      location,
      reminderType,
      registrationId,
    },
    correlationId,
  });
};

module.exports = {
  sendEventReminderEmail,
  queueEventReminderEmail,
};
