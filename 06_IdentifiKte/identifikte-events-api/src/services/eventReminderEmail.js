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
  const dates = [startDate, endDate]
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
  if (dates.length === 1) return dates[0];
  return `${dates[0]} - ${dates[1]}`;
};

const formatLocation = (location) => {
  if (!location) return 'Ubicación a confirmar';
  if (typeof location === 'string') return escapeHtml(location);
  return escapeHtml(location.name || location.address || 'Ubicación a confirmar');
};

const sendEventReminderEmail = async (payload) => {
  const { recipientEmail, eventName, startDate, endDate, location, reminderType, registrationId, _correlationId } = payload;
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
      <h2 style="font-family: Arial, sans-serif; font-size: 24px; font-weight: 800; margin: 0 0 16px; color: #111827;">¡Tu evento ${timeText}!</h2>
      <p style="font-family: Arial, sans-serif; font-size: 16px; line-height: 1.5; margin: 0 0 24px; color: #4b5563;">
        Hola, te recordamos que tu evento <strong>${escapeHtml(eventName)}</strong> está muy cerca. Prepara todo para disfrutarlo al máximo.
      </p>

      <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 20px; margin-bottom: 24px;">
        <h3 style="font-family: Arial, sans-serif; font-size: 16px; font-weight: 700; margin: 0 0 12px; color: #111827;">Detalles del Evento</h3>
        
        <div style="margin-bottom: 8px;">
          <strong style="color: #374151; font-size: 14px;">📅 Fecha:</strong>
          <span style="color: #4b5563; font-size: 14px; margin-left: 4px;">${formattedDate}</span>
        </div>
        
        <div>
          <strong style="color: #374151; font-size: 14px;">📍 Ubicación:</strong>
          <span style="color: #4b5563; font-size: 14px; margin-left: 4px;">${formattedLocation}</span>
        </div>
      </div>

      <p style="font-family: Arial, sans-serif; font-size: 16px; line-height: 1.5; margin: 0 0 24px; color: #4b5563; text-align: center;">
        Recuerda llevar tu entrada digital (Código QR) en tu celular para ingresar.
      </p>

      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
        <tr>
          <td align="center">
            <a href="${walletLink}" style="display: inline-block; background-color: #22c55e; color: #ffffff; font-family: Arial, sans-serif; font-size: 16px; font-weight: 700; text-decoration: none; padding: 14px 28px; border-radius: 8px;">
              Ver mi entrada
            </a>
          </td>
        </tr>
      </table>
    `;

    const finalHtml = wrapEmailHtml({
      content: innerHtml,
      previewText: `Recordatorio: ${eventName} ${timeText}`,
    });

    const info = await sendMail({
      to: recipientEmail,
      subject: `Recordatorio: ${eventName} es ${subjectTimeText}`,
      html: finalHtml,
      text: `Recordatorio: ${eventName} es ${subjectTimeText}.\\n\\nFecha: ${formattedDate}\\nUbicación: ${formattedLocation}\\n\\nIngresa a tu cuenta para ver tu entrada: ${walletLink}`,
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
