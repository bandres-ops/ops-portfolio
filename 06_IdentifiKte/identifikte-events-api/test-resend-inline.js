require('dotenv').config();

async function testResend() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.log('No RESEND_API_KEY');
    return;
  }

  // Create a 1x1 transparent PNG base64
  const base64Png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  const payload = {
    from: 'IdentifiKte <onboarding@resend.dev>',
    to: ['delivered@resend.dev'], // Resend test email
    subject: 'Test Inline Image',
    html: '<p>Here is an inline image: <img src="cid:my-inline-image" /></p>',
    attachments: [
      {
        filename: 'test.png',
        content: base64Png,
        content_id: 'my-inline-image',
        content_disposition: 'inline',
        content_type: 'image/png'
      }
    ]
  };

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json();
  console.log('Resend Response Status:', response.status);
  console.log('Resend Response Body:', JSON.stringify(data, null, 2));
}

testResend().catch(console.error);
