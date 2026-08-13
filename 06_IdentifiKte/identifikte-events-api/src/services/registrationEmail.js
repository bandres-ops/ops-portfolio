const { FRONTEND_URL, APP_BASE_URL } = require('../config/env');
const { redactEmail } = require('../utils/redact');
const { redactEmail } = require('../utils/redact');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { sendMail } = require('./emailTransport');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { checkOrgLimit } = require('../middleware/checkLimits');
const StorageFactory = require('./storage/StorageFactory');
const { wrapEmailHtml } = require('./email/emailLayout');

const QR_EMAIL_CID = 'registration-qr-code';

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

      const day = String(date.getDate()).padStart(2, '0');
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const year = date.getFullYear();

      return `${day}/${month}/${year}`;
    })
    .filter(Boolean);

  if (dates.length === 0) {
    return 'Fecha a confirmar';
  }

  return dates[0];
};

const formatLocation = (location) => {
  if (!location) {
    return 'Ubicacion a confirmar';
  }

  if (typeof location === 'string') {
    return location.trim() || 'Ubicacion a confirmar';
  }

  if (typeof location === 'object') {
    const parts = [location.name, location.address, location.city, location.state]
      .map((value) => String(value || '').trim())
      .filter(Boolean);

    if (parts.length > 0) {
      return parts.join(' | ');
    }
  }

  return 'Ubicacion a confirmar';
};

const buildRegistrationQrEmailText = (payload) => {
  const { registration, event } = payload;
  const eventName = String(event?.name || 'Tu entrada').trim();
  const fullName = String(registration?.full_name || 'participante').trim();
  const qrCode = String(registration?.qr_code || '').trim();
  const eventDates = formatDateRange(event?.start_date, event?.end_date);
  const eventLocation = formatLocation(event?.location);
  const frontendUrl = String(FRONTEND_URL || '').trim();
  const magicToken = payload?.magicToken || null;
  const { normalizeRegistrationFormSchema } = require('./registrationFormSchema');
  const schema = event?.registration_form_schema ? normalizeRegistrationFormSchema(event.registration_form_schema) : null;
  const hasPassword = schema ? schema.fields.some(f => f.type === 'password' || f.key === 'password') : false;
  
  const orgSettings = event?.settings || registration?.event_settings || {};

  return [
    `Hola ${fullName},`,
    '',
    `Tu pago fue confirmado y ya tenes tu QR para ${eventName}.`,
    `Fecha: ${eventDates}.`,
    `Ubicacion: ${eventLocation}.`,
    orgSettings.custom_email_message ? `\nMensaje del organizador:\n${orgSettings.custom_email_message}\n` : null,
    qrCode ? `Codigo QR: ${qrCode}.` : null,
    (hasPassword && magicToken)
      ? `Si necesitas abrir tu Wallet mágicamente, haz clic aquí: ${frontendUrl}/magic-login?token=${magicToken}`
      : (hasPassword && frontendUrl) ? `Si necesitas volver a abrir la web: ${frontendUrl}` : null,
    '',
    'Adjuntamos la imagen del QR en este email.',
  ]
    .filter(Boolean)
    .join('\n');
};

const buildRegistrationQrEmailHtml = (payload) => {
  const { registration, event } = payload;
  const eventName = escapeHtml(event?.name || registration?.event_name || 'Tu entrada');
  const fullName = escapeHtml(registration?.full_name || 'participante');
  const qrCode = escapeHtml(registration?.qr_code || '');
  const eventDates = escapeHtml(formatDateRange(event?.start_date || registration?.event_start_date, event?.end_date || registration?.event_end_date));
  const eventLocation = escapeHtml(formatLocation(event?.location || registration?.event_location));
  const frontendUrl = escapeHtml(FRONTEND_URL || '');
  const magicToken = payload?.magicToken || null;
  
  const { normalizeRegistrationFormSchema } = require('./registrationFormSchema');
  const schema = event?.registration_form_schema ? normalizeRegistrationFormSchema(event.registration_form_schema) : null;
  const hasPassword = schema ? schema.fields.some(f => f.type === 'password' || f.key === 'password') : false;

  // Organization Settings (from event.settings or registration.event_settings)
  const orgSettings = event?.settings || registration?.event_settings || {};
  const orgLogoUrl = escapeHtml(orgSettings.logo_url || '');
  const orgContactEmail = escapeHtml(orgSettings.email_sender || orgSettings.contact_email || 'hola@identifikte.app');
  
  const logoHtml = orgLogoUrl 
    ? `<div style="text-align: center; margin-bottom: 20px;"><img src="${orgLogoUrl}" alt="Logo de la Organización" style="max-height: 80px; max-width: 200px; border-radius: 12px; object-fit: contain; background: #ffffff; padding: 4px;" /></div>`
    : `<div style="font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#9ca3af; text-align: center; margin-bottom: 16px;">IdentifiKte Events</div>`;

  const content = `
            <tr>
              <td style="background:linear-gradient(135deg,#0f766e 0%,#115e59 100%); border-radius:24px 24px 0 0; padding:28px 32px; color:#fff;">
                ${logoHtml}
                <div class="hero" style="font-size:32px; line-height:1.2; font-weight:700; margin-top:8px; text-align: center;">¡Preparate para ${eventName}!</div>
                <div style="margin-top:16px; font-size:16px; line-height:1.5; color:#d1d5db; text-align: center;">Hola ${fullName}, tu pago ya fue confirmado y estás oficialmente inscripto/a en <strong style="color:#fff;">${eventName}</strong>.</div>
              </td>
            </tr>
            <tr>
              <td class="content" style="background:#ffffff; padding:32px; border-radius:0 0 24px 24px; box-shadow:0 20px 40px rgba(15,23,42,0.12);">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="padding-bottom:24px;">
                      <div style="font-size:15px; line-height:1.7; color:#374151;">
                        ¡Qué bueno que seas parte de La Lujaneta! Guardá este email ya que el código QR que ves abajo es tu pase de acceso oficial para el evento. En el transcurso de las próximas horas, nuestro equipo te agregará al grupo de WhatsApp para pasarte toda la info.
                      </div>
                      ${orgSettings.custom_email_message ? `
                      <div style="margin-top:20px; padding:20px; background:#f8fafc; border-left:4px solid #0f766e; border-radius:8px; font-size:15px; line-height:1.6; color:#1f2937; white-space: pre-wrap;">
                        ${escapeHtml(orgSettings.custom_email_message)}
                      </div>
                      ` : ''}
                    </td>
                  </tr>
                  <tr>
                    <td style="padding-bottom:20px;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border:1px solid #e5e7eb; border-radius:20px; background:#f9fafb;">
                        <tr>
                          <td style="padding:20px 20px 8px 20px;">
                            <div style="font-size:12px; text-transform:uppercase; letter-spacing:0.08em; color:#6b7280;">Evento</div>
                            <div style="font-size:20px; font-weight:700; color:#111827; margin-top:4px;">${eventName}</div>
                          </td>
                        </tr>
                        <tr>
                          <td style="padding:0 20px 20px 20px;">
                            <div style="font-size:14px; line-height:1.7; color:#374151;">
                              <div><strong>Fecha:</strong> ${eventDates}</div>
                              <div><strong>Ubicacion:</strong> ${eventLocation}</div>
                            </div>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td align="center" class="qr-box" style="padding:8px 0 20px 0;">
                      <div style="display:inline-block; padding:16px; background:#ffffff; border:1px solid #e5e7eb; border-radius:24px;">
                        <img src="cid:${QR_EMAIL_CID}" alt="QR de acceso" width="280" height="280" style="display:block; width:280px; height:280px; border-radius:18px;" />
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding-top:6px;">
                      ${hasPassword ? `
                      <div style="margin:16px 0 24px 0; text-align:center;">
                        ${magicToken 
                          ? '<a href="' + frontendUrl + '/magic-login?token=' + magicToken + '" style="display:inline-block; background:#111827; color:#fff; text-decoration:none; padding:12px 20px; border-radius:10px; font-weight:600; font-size:14px;">Abrir Billetera Mágicamente</a>' 
                          : frontendUrl ? '<a href="' + frontendUrl + '/wallet" style="display:inline-block; background:#111827; color:#fff; text-decoration:none; padding:12px 20px; border-radius:10px; font-weight:600; font-size:14px;">Ver en la Billetera</a>' : ''}
                      </div>
                      <div style="font-size:14px; line-height:1.6; color:#4b5563; text-align:center;">
                        <strong>Nota:</strong> No es estrictamente necesario que uses la aplicación, pero te resultará mucho más cómodo para guardar tu QR y gestionar tu acreditación.
                        <br/><br/>
                        ${frontendUrl ? `Si preferís usar la web, podés entrar acá: <a href="${frontendUrl}" style="color:#0f766e; text-decoration:none; font-weight:bold;">${frontendUrl}</a>` : ''}
                      </div>
                      ` : ''}
                      <div style="margin-top: 24px; padding-top: 24px; border-top: 1px solid #e5e7eb; font-size:14px; line-height:1.6; color:#4b5563; text-align:center;">
                        Si tienes alguna duda comunícate a <strong>${orgContactEmail}</strong> y nuestro equipo te las resolverá.
                      </div>
                </table>
              </td>
            </tr>`;

  return wrapEmailHtml({
    title: 'Tu QR esta listo',
    preheader: `Confirmamos tu pago para \${eventName}. Abre este correo para ver tu código QR de acceso.`,
    content
  });
};

const buildEmailSubject = ({ registration, event }) =>
  `Tu QR para ${String(event?.name || registration?.event_name || 'IdentifiKte Events').trim()}`;

const sendRegistrationQrEmail = async (payload) => {
  const { registration, event } = payload;
  const qrKey = payload.qrKey || payload.qrImagePath;
  const emailTo = String(registration?.email || '').trim();
  if (!emailTo) {
    throw new AppError('La inscripcion no tiene email para enviar el QR', 400, 'REGISTRATION_EMAIL_REQUIRED');
  }

  if (!qrKey) {
    throw new AppError('La clave del QR es requerida para enviar el email', 500, 'QR_IMAGE_REQUIRED');
  }

  const qrStream = await StorageFactory.getInstance().getStream(qrKey);
  const qrBuffer = await new Promise((resolve, reject) => {
    const chunks = [];
    qrStream.on('data', chunk => chunks.push(chunk));
    qrStream.on('end', () => resolve(Buffer.concat(chunks)));
    qrStream.on('error', reject);
  });

  const qrImageFileName = `qr-${registration?.id || 'acceso'}.png`;
  const html = buildRegistrationQrEmailHtml({ registration, event, magicToken: payload.magicToken });
  const text = buildRegistrationQrEmailText({ registration, event, magicToken: payload.magicToken });

  const info = await sendMail({
    to: emailTo,
    replyTo: event?.settings?.email_sender || undefined,
    fromName: event?.settings?.sender_name || undefined,
    fromEmail: event?.settings?.email_sender || undefined,
    subject: buildEmailSubject({ registration, event }),
    text,
    html,
    attachments: [
      {
        filename: qrImageFileName,
        content: qrBuffer,
        cid: QR_EMAIL_CID,
        contentType: 'image/png',
        contentDisposition: 'inline',
      },
    ],
  });

  logger.info(
    {
      registrationId: registration?.id,
      email: redactEmail(emailTo),
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
    },
    'QR email sent'
  );

  return info;
};

const queueRegistrationQrEmail = async (payload, { client, correlationId } = {}) => {
  const emailTo = String(payload?.registration?.email || '').trim();
  const registrationId = payload?.registration?.id || null;
  const eventId = payload?.event?.id || payload?.registration?.event_id || null;

  if (!emailTo) {
    throw new AppError('La inscripcion no tiene email para encolar el QR', 400, 'REGISTRATION_EMAIL_REQUIRED');
  }

  // Check email limits for the organization
  const organizationId = payload?.event?.organization_id || payload?.registration?.organization_id;
  if (organizationId) {
    try {
      await checkOrgLimit(organizationId, 'emails');
    } catch (err) {
      logger.warn({ organizationId, emailTo, err: err.message }, 'Email limit exceeded, skipping QR email queue');
      // No lanzamos error para no fallar el checkout completo, simplemente no lo enviamos.
      return null; 
    }
  }

  const job = await enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.REGISTRATION_QR,
    recipientEmail: emailTo,
    payload,
    correlationId,
    organizationId,
  });

  logger.info(
    {
      jobId: job.id,
      registrationId,
      email: redactEmail(emailTo),
      eventId,
    },
    'QR email queued'
  );

  return job;
};

module.exports = {
  sendRegistrationQrEmail,
  queueRegistrationQrEmail,
  buildRegistrationQrEmailHtml,
  buildRegistrationQrEmailText,
};
