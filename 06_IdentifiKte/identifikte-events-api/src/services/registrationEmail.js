const nodemailer = require('nodemailer');
const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, FRONTEND_URL } = require('../config/env');
const { logger } = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');

const QR_EMAIL_CID = 'registration-qr-code';

let cachedTransporter = null;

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

  if (dates.length === 0) {
    return 'Fecha a confirmar';
  }

  if (dates.length === 1) {
    return dates[0];
  }

  return `${dates[0]} - ${dates[1]}`;
};

const formatLocation = (location) => {
  if (!location) {
    return 'Ubicacion a confirmar';
  }

  if (typeof location === 'string') {
    return location.trim() || 'Ubicacion a confirmar';
  }

  if (typeof location === 'object') {
    const parts = [
      location.name,
      location.address,
      location.city,
      location.state,
    ]
      .map((value) => String(value || '').trim())
      .filter(Boolean);

    if (parts.length > 0) {
      return parts.join(' | ');
    }
  }

  return 'Ubicacion a confirmar';
};

const getMailerConfig = () => {
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !SMTP_FROM) {
    return null;
  }

  return {
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: Number(SMTP_PORT) === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
    from: SMTP_FROM,
  };
};

const getTransporter = () => {
  const config = getMailerConfig();
  if (!config) {
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.auth,
    });
  }

  return {
    transporter: cachedTransporter,
    from: config.from,
  };
};

const buildRegistrationQrEmailText = ({ registration, event }) => {
  const eventName = String(event?.name || 'Tu entrada').trim();
  const fullName = String(registration?.full_name || 'participante').trim();
  const qrCode = String(registration?.qr_code || '').trim();
  const eventDates = formatDateRange(event?.start_date, event?.end_date);
  const eventLocation = formatLocation(event?.location);
  const frontendUrl = String(FRONTEND_URL || '').trim();

  return [
    `Hola ${fullName},`,
    '',
    `Tu pago fue confirmado y ya tenes tu QR para ${eventName}.`,
    `Fecha: ${eventDates}.`,
    `Ubicacion: ${eventLocation}.`,
    qrCode ? `Codigo QR: ${qrCode}.` : null,
    frontendUrl ? `Si necesitas volver a abrir la web: ${frontendUrl}` : null,
    '',
    'Adjuntamos la imagen del QR en este email.',
  ]
    .filter(Boolean)
    .join('\n');
};

const buildRegistrationQrEmailHtml = ({ registration, event }) => {
  const eventName = escapeHtml(event?.name || 'Tu entrada');
  const fullName = escapeHtml(registration?.full_name || 'participante');
  const qrCode = escapeHtml(registration?.qr_code || '');
  const eventDates = escapeHtml(formatDateRange(event?.start_date, event?.end_date));
  const eventLocation = escapeHtml(formatLocation(event?.location));
  const frontendUrl = escapeHtml(FRONTEND_URL || '');

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>Tu QR esta listo</title>
    <style>
      @media only screen and (max-width: 640px) {
        .container { width: 100% !important; }
        .content { padding: 24px 18px !important; }
        .hero { font-size: 28px !important; line-height: 1.15 !important; }
        .qr-box img { width: 220px !important; height: 220px !important; }
      }
    </style>
  </head>
  <body style="margin:0; padding:0; background:#f3f4f6; font-family:Arial,Helvetica,sans-serif; color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f4f6; width:100%;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" class="container" width="640" cellspacing="0" cellpadding="0" border="0" style="width:640px; max-width:640px;">
            <tr>
              <td style="background:linear-gradient(135deg,#111827 0%,#1f2937 100%); border-radius:24px 24px 0 0; padding:28px 32px; color:#fff;">
                <div style="font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#9ca3af;">IdentifiKte Events</div>
                <div class="hero" style="font-size:34px; line-height:1.1; font-weight:700; margin-top:8px;">Tu QR esta listo</div>
                <div style="margin-top:10px; font-size:16px; line-height:1.5; color:#d1d5db;">Hola ${fullName}, ya confirmamos tu pago para <strong style="color:#fff;">${eventName}</strong>.</div>
              </td>
            </tr>
            <tr>
              <td class="content" style="background:#ffffff; padding:32px; border-radius:0 0 24px 24px; box-shadow:0 20px 40px rgba(15,23,42,0.12);">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="padding-bottom:24px;">
                      <div style="font-size:15px; line-height:1.7; color:#374151;">
                        Guarda este email o presenta el QR al ingresar. Tambien adjuntamos la imagen para descargarla facilmente.
                      </div>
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
                              ${qrCode ? `<div><strong>Codigo:</strong> ${qrCode}</div>` : ''}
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
                      <div style="font-size:14px; line-height:1.7; color:#4b5563;">
                        Si necesitas volver a abrir la plataforma, usa este enlace:
                        ${frontendUrl ? `<a href="${frontendUrl}" style="color:#0f766e; text-decoration:none;">${frontendUrl}</a>` : 'Consulta con el equipo de acreditacion.'}
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
};

const buildEmailSubject = ({ registration, event }) =>
  `Tu QR para ${String(event?.name || registration?.event_name || 'IdentifiKte Events').trim()}`;

const sendRegistrationQrEmail = async ({ registration, event, qrImagePath }) => {
  const transporterConfig = getTransporter();

  if (!transporterConfig) {
    throw new AppError(
      'SMTP no configurado en el servidor',
      503,
      'SMTP_NOT_CONFIGURED'
    );
  }

  const emailTo = String(registration?.email || '').trim();
  if (!emailTo) {
    throw new AppError('La inscripcion no tiene email para enviar el QR', 400, 'REGISTRATION_EMAIL_REQUIRED');
  }

  if (!qrImagePath) {
    throw new AppError('La imagen del QR es requerida para enviar el email', 500, 'QR_IMAGE_REQUIRED');
  }

  const qrImageFileName = `qr-${String(registration?.qr_code || registration?.id || 'registration')}.png`;
  const html = buildRegistrationQrEmailHtml({ registration, event });
  const text = buildRegistrationQrEmailText({ registration, event });

  const info = await transporterConfig.transporter.sendMail({
    from: transporterConfig.from,
    to: emailTo,
    subject: buildEmailSubject({ registration, event }),
    text,
    html,
    attachments: [
      {
        filename: qrImageFileName,
        path: qrImagePath,
        cid: QR_EMAIL_CID,
        contentType: 'image/png',
      },
    ],
  });

  logger.info(
    {
      registrationId: registration?.id,
      email: emailTo,
      messageId: info.messageId,
      accepted: info.accepted,
      rejected: info.rejected,
    },
    'QR email sent'
  );

  return info;
};

const queueRegistrationQrEmail = (payload) => {
  void sendRegistrationQrEmail(payload).catch((err) => {
    const context = {
      registrationId: payload?.registration?.id,
      email: payload?.registration?.email,
      eventId: payload?.event?.id || payload?.registration?.event_id,
      code: err?.code || 'SMTP_SEND_FAILED',
    };

    if (err?.code === 'SMTP_NOT_CONFIGURED') {
      logger.warn(context, 'QR email skipped because SMTP is not configured');
      return;
    }

    logger.error({ ...context, err }, 'QR email delivery failed');
  });
};

module.exports = {
  sendRegistrationQrEmail,
  queueRegistrationQrEmail,
  buildRegistrationQrEmailHtml,
  buildRegistrationQrEmailText,
};
