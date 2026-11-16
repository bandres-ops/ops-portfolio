const { randomUUID } = require('crypto');
const { readFileSync } = require('fs');
const { join } = require('path');
const PLATFORM_LOGO_CID = 'identifikte-platform-logo';
const platformLogo = readFileSync(join(__dirname, '../assets/email/identifikte-logo.png'));
const { FRONTEND_URL, APP_BASE_URL } = require('../config/env');
const { redactEmail } = require('../utils/redact');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const { sendMail } = require('./emailTransport');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { checkOrgLimit } = require('../middleware/checkLimits');
const StorageFactory = require('./storage/StorageFactory');
const { wrapEmailHtml } = require('./email/emailLayout');
const { encrypt } = require('./cryptoService');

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
  const { registration, event, emailBrand } = payload;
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
    `Tu pago fue confirmado y ya tenes tu QR para retirar el kit de ${eventName}.`,
    'Para ingresar al evento usá tu carnet vigente; verificaremos tu inscripción y pago.',
    'En las próximas horas te agregaremos al grupo oficial de WhatsApp de La Lujaneta para ir juntos en la pere 🤗',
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
  const { registration, event, emailBrand } = payload;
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

  const orgSettings = event?.settings || registration?.event_settings || {};
  const orgContactEmail = escapeHtml(orgSettings.email_sender || orgSettings.contact_email || 'hola@identifikte.app');
  const platformLogoUrl = `cid:${PLATFORM_LOGO_CID}`;

  const content = `
    <!-- Platform logo -->
    <div style="text-align:center; margin-bottom:24px;">
      <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;"><tr><td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:10px 16px;border-radius:12px;"><img src="${escapeHtml(platformLogoUrl)}" alt="IdentifiKTE" width="180" height="45" style="display:block;width:180px;height:45px;border:0;outline:none;text-decoration:none;color:#101713;font-size:18px;font-weight:700;" /></td></tr></table>
    </div>

    <!-- Title & Intro -->
    <h2 style="margin:0 0 16px 0; font-size:24px; font-weight:700; color:#F5F7F6; letter-spacing:-0.5px; text-align:center;">
      ¡Tu lugar está confirmado! 🎉
    </h2>
    <p style="margin:0 0 32px 0; font-size:16px; line-height:24px; color:#A7AFAC; text-align:center;">
      Hola, ${fullName}. ¡Qué alegría tenerte con nosotros! Guardamos tu lugar y tu entrada ya está lista para acompañarte en el evento. En las próximas horas te agregaremos al grupo oficial de WhatsApp de La Lujaneta para ir juntos en la pere 🤗
    </p>

    <!-- Event Info Box -->
    <div style="margin:0 0 32px 0; border:1px solid #30383A; border-radius:12px; background-color:#1A1E1F; overflow:hidden;">
      <div style="padding:20px; background-color:#121416; border-bottom:1px solid #30383A;">
        <p style="margin:0 0 4px 0; font-size:12px; text-transform:uppercase; letter-spacing:0.05em; font-weight:600; color:#747D79;">Evento</p>
        <p style="margin:0; font-size:18px; font-weight:700; color:#F5F7F6;">${eventName}</p>
      </div>
      <div style="padding:20px;">
        <p style="margin:0 0 12px 0; font-size:14px; line-height:20px; color:#A7AFAC;">
          <strong style="color:#F5F7F6;">Fecha:</strong> ${eventDates}
        </p>
        <p style="margin:0; font-size:14px; line-height:20px; color:#A7AFAC;">
          <strong style="color:#F5F7F6;">Ubicación:</strong> ${eventLocation}
        </p>
      </div>
    </div>

    <!-- QR Code Box -->
    <div style="margin:0 0 32px 0; text-align:center;">
      <div style="display:inline-block; padding:16px; background-color:#ffffff; border:1px solid #30383A; border-radius:16px; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05);">
        <img src="cid:${QR_EMAIL_CID}" alt="Código QR de acceso para ${fullName}" width="280" height="280" style="display:block; width:280px; height:280px; border-radius:12px;" />
      </div>
      <p style="margin:16px 0 0 0; font-size:13px; color:#747D79;">
        Presentá este código QR para retirar tu kit. Para ingresar al evento usá tu carnet vigente; verificaremos tu inscripción y pago.
      </p>
    </div>

    <!-- Actions / Wallet -->
    ${hasPassword ? `
    <div style="margin:0 0 32px 0; text-align:center;">
      ${magicToken 
        ? `<a href="${frontendUrl}/magic-login?token=${magicToken}" class="btn" style="display:inline-block; background-color:#22B982; color:#07110D; font-size:15px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:8px;">Abrir Billetera Mágicamente</a>` 
        : frontendUrl ? `<a href="${frontendUrl}/wallet" class="btn" style="display:inline-block; background-color:#22B982; color:#07110D; font-size:15px; font-weight:600; text-decoration:none; padding:12px 24px; border-radius:8px;">Ver en la Billetera</a>` : ''}
    </div>
    <div style="margin:0 0 32px 0; font-size:14px; line-height:22px; color:#A7AFAC; text-align:center; padding:16px; background-color:#121416; border-radius:8px;">
      <strong>Nota:</strong> No es estrictamente necesario que uses la aplicación, pero te resultará mucho más cómodo para guardar tu QR y gestionar tu acreditación.
      ${frontendUrl ? `<br/><br/>Si preferís usar la web, podés entrar acá: <a href="${frontendUrl}" style="color:#22B982; text-decoration:underline;">${frontendUrl}</a>` : ''}
    </div>
    ` : ''}

  `;

  return wrapEmailHtml({
    title: 'Tu entrada está lista',
    preheader: `Confirmamos tu pago para ${eventName}. Abre este correo para ver tu código QR de acceso.`,
    content,
    emailBrand: emailBrand ? { ...emailBrand, organizationName: null } : emailBrand,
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
  const html = buildRegistrationQrEmailHtml({ registration, event, magicToken: payload.magicToken, emailBrand: payload.emailBrand });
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
      { filename: 'identifikte-logo.png', content: platformLogo, cid: PLATFORM_LOGO_CID, contentType: 'image/png', contentDisposition: 'inline' },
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
      messageId: typeof info === 'string' ? info : info?.messageId,
      accepted: info?.accepted,
      rejected: info?.rejected,
    },
    'QR email sent'
  );

  return info;
};

const queueRegistrationQrEmail = async (payload, { client, correlationId, resetExisting = false } = {}) => {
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
      await checkOrgLimit(organizationId, 'emails', {}, client);
    } catch (err) {
      logger.warn({ organizationId, emailTo, err: err.message }, 'Email limit exceeded, skipping QR email queue');
      // No lanzamos error para no fallar el checkout completo, simplemente no lo enviamos.
      return null; 
    }
  }

  const { magicToken, ...emailPayload } = payload;
  const storedPayload = magicToken
    ? { ...emailPayload, encryptedMagicToken: encrypt(magicToken) }
    : emailPayload;

  const job = await enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.REGISTRATION_QR,
    recipientEmail: emailTo,
    payload: storedPayload,
    correlationId,
    organizationId,
    // A deliberate resend is a new delivery. Reopening the original job would
    // reuse its provider idempotency key and Resend would replay the first result.
    // Automatic retries retain the new job ID, preventing accidental duplicates.
    idempotencyKey: registrationId
      ? `registration-qr:${registrationId}${resetExisting ? `:resend:${correlationId || randomUUID()}` : ''}`
      : null,
    resetOnConflict: false,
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

