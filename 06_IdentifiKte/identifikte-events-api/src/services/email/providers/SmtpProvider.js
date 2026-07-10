const nodemailer = require('nodemailer');
const BaseProvider = require('./BaseProvider');

class SmtpProvider extends BaseProvider {
  constructor(config) {
    super(config);
    this.transporter = nodemailer.createTransport({
      host: config.credentials.host,
      port: Number(config.credentials.port),
      secure: Number(config.credentials.port) === 465,
      auth: {
        user: config.credentials.user,
        pass: config.credentials.pass,
      },
    });
  }

  async send({ to, subject, text, html, replyTo, attachments = [] }) {
    const info = await this.transporter.sendMail({
      from: this.getSender(),
      replyTo: replyTo || undefined,
      to,
      subject,
      text,
      html,
      attachments,
    });
    return info.messageId;
  }
}

module.exports = SmtpProvider;
