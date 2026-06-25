const nodemailer = require('nodemailer');
const { Resend } = require('resend');
const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, RESEND_API_KEY } = require('../config/env');
const { AppError } = require('../middleware/errorHandler');

let cachedTransporter = null;
let resendClient = null;

const getMailerConfig = () => {
  if (RESEND_API_KEY) {
    if (!resendClient) {
      resendClient = new Resend(RESEND_API_KEY);
    }
    return {
      provider: 'resend',
      client: resendClient,
      from: SMTP_FROM || 'IdentifiKte <onboarding@resend.dev>',
    };
  }

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !SMTP_FROM) {
    return null;
  }

  return {
    provider: 'smtp',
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

  if (config.provider === 'resend') {
    return { provider: 'resend', client: config.client, from: config.from };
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
    provider: 'smtp',
    transporter: cachedTransporter,
    from: config.from,
  };
};

const sendMail = async ({ to, subject, text, html, attachments = [] }) => {
  const transporterConfig = getTransporter();

  if (!transporterConfig) {
    throw new AppError('Proveedor de email (SMTP / Resend) no configurado en el servidor', 503, 'EMAIL_NOT_CONFIGURED');
  }

  const emailTo = String(to || '').trim();
  if (!emailTo) {
    throw new AppError('El destinatario del email es requerido', 400, 'EMAIL_RECIPIENT_REQUIRED');
  }

  if (transporterConfig.provider === 'resend') {
    const resendAttachments = attachments.map(att => ({
      filename: att.filename,
      content: att.content,
    }));

    const response = await transporterConfig.client.emails.send({
      from: transporterConfig.from,
      to: [emailTo],
      subject,
      text,
      html,
      attachments: resendAttachments.length > 0 ? resendAttachments : undefined,
    });

    if (response.error) {
      throw new Error(response.error.message || 'Error enviando email vía Resend');
    }
    
    return response.data;
  }

  return transporterConfig.transporter.sendMail({
    from: transporterConfig.from,
    to: emailTo,
    subject,
    text,
    html,
    attachments,
  });
};

module.exports = {
  getMailerConfig,
  getTransporter,
  sendMail,
};
