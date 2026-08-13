const BaseProvider = require('./BaseProvider');

class ResendProvider extends BaseProvider {
  async send({ to, subject, text, html, replyTo, attachments = [], idempotencyKey }) {
    const resendAttachments = await Promise.all(attachments.map(async (att) => {
      let content = att.content;
      if (content && typeof content.on === 'function') {
        const chunks = [];
        for await (const chunk of content) {
          chunks.push(chunk);
        }
        content = Buffer.concat(chunks);
      }
      const mappedAtt = {
        filename: att.filename,
        content: content.toString('base64'),
      };
      if (att.cid) {
        mappedAtt.content_id = att.cid;
        mappedAtt.contentId = att.cid;
        mappedAtt.content_disposition = att.contentDisposition || 'inline';
      }
      if (att.contentType) {
        mappedAtt.content_type = att.contentType;
      }
      return mappedAtt;
    }));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const headers = {
        'Authorization': `Bearer ${this.config.credentials.api_key || this.config.credentials.apiKey}`,
        'Content-Type': 'application/json',
      };
      if (idempotencyKey) {
        headers['Idempotency-Key'] = String(idempotencyKey);
      }

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          from: this.getSender(),
          reply_to: replyTo || undefined,
          to: [to],
          subject,
          text,
          html,
          attachments: resendAttachments.length > 0 ? resendAttachments : undefined,
        }),
        signal: controller.signal
      });

      const data = await response.json();

    if (!response.ok) {
      throw new Error(`Resend Error: ${data.message || 'Unknown error'}`);
    }

      return data.id;
    } finally {
      clearTimeout(timeout);
    }
  }
}

module.exports = ResendProvider;
