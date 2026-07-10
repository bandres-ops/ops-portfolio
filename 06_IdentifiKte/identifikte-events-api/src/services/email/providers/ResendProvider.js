const BaseProvider = require('./BaseProvider');

class ResendProvider extends BaseProvider {
  async send({ to, subject, text, html, replyTo, attachments = [] }) {
    const resendAttachments = await Promise.all(attachments.map(async (att) => {
      let content = att.content;
      if (content && typeof content.on === 'function') {
        const chunks = [];
        for await (const chunk of content) {
          chunks.push(chunk);
        }
        content = Buffer.concat(chunks);
      }
      return {
        filename: att.filename,
        content: content.toString('base64'),
        ...(att.cid && { id: att.cid }), // Some APIs use 'id' instead of 'cid' for inline
        ...(att.cid && { cid: att.cid }),
      };
    }));

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.config.credentials.api_key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.getSender(),
        reply_to: replyTo || undefined,
        to: [to],
        subject,
        text,
        html,
        attachments: resendAttachments.length > 0 ? resendAttachments : undefined,
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(`Resend Error: ${data.message || 'Unknown error'}`);
    }

    return data.id;
  }
}

module.exports = ResendProvider;
