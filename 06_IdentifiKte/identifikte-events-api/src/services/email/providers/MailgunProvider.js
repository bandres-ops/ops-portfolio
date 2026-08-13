const BaseProvider = require('./BaseProvider');

class MailgunProvider extends BaseProvider {
  async send({ to, subject, text, html, attachments = [], idempotencyKey }) {
    const { domain, api_key, region = 'us' } = this.config.credentials;
    const baseUrl = region === 'eu' ? 'https://api.eu.mailgun.net/v3' : 'https://api.mailgun.net/v3';
    
    const formData = new FormData();
    formData.append('from', this.getSender());
    formData.append('to', to);
    formData.append('subject', subject);
    
    if (text) formData.append('text', text);
    if (html) formData.append('html', html);

    if (attachments && attachments.length > 0) {
      for (const att of attachments) {
        const blob = new Blob([att.content]);
        formData.append('attachment', blob, att.filename);
      }
    }

    const authHeader = 'Basic ' + Buffer.from(`api:${api_key}`).toString('base64');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const headers = {
        'Authorization': authHeader,
      };
      
      const response = await fetch(`${baseUrl}/${domain}/messages`, {
        method: 'POST',
        headers,
        body: formData,
        signal: controller.signal
      });

      const data = await response.json();

    if (!response.ok) {
      throw new Error(`Mailgun Error: ${data.message || 'Unknown error'}`);
    }

      return data.id;
    } finally {
      clearTimeout(timeout);
    }
  }
}

module.exports = MailgunProvider;
