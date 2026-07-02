const BaseProvider = require('./BaseProvider');

class PostmarkProvider extends BaseProvider {
  async send({ to, subject, text, html, attachments = [] }) {
    const postmarkAttachments = attachments.map(att => ({
      Name: att.filename,
      Content: att.content.toString('base64'),
      ContentType: 'application/octet-stream' // Simplified for MVP
    }));

    const response = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'X-Postmark-Server-Token': this.config.credentials.server_token,
      },
      body: JSON.stringify({
        From: this.getSender(),
        To: to,
        Subject: subject,
        HtmlBody: html,
        TextBody: text,
        Attachments: postmarkAttachments.length > 0 ? postmarkAttachments : undefined,
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(`Postmark Error: ${data.Message || 'Unknown error'}`);
    }

    return data.MessageID;
  }
}

module.exports = PostmarkProvider;
