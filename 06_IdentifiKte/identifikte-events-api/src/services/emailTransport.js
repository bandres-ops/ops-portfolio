const nodemailer = require('nodemailer');
const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = require('../config/env');
const { AppError } = require('../middleware/errorHandler');

let cachedTransporter = null;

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

const sendMail = async ({ to, subject, text, html, attachments = [] }) => {
  const transporterConfig = getTransporter();

  if (!transporterConfig) {
    throw new AppError('SMTP no configurado en el servidor', 503, 'SMTP_NOT_CONFIGURED');
  }

  const emailTo = String(to || '').trim();
  if (!emailTo) {
    throw new AppError('El destinatario del email es requerido', 400, 'EMAIL_RECIPIENT_REQUIRED');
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
