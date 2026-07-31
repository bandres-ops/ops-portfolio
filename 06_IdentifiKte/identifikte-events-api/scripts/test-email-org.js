require('dotenv').config();
const { sendMail } = require('../src/services/emailTransport');

const main = async () => {
  try {
    const orgId = '77921966-a059-4d63-99a3-5b6b1eff979e'; // La Lujaneta ID
    console.log('Sending test email for La Lujaneta...');
    const result = await sendMail({
      organizationId: orgId,
      to: 'aguzman@tutain.com',
      subject: 'Test from La Lujaneta via Script',
      html: '<p>If you see this, La Lujaneta Resend config works!</p>'
    });
    console.log('Send mail result:', result);
  } catch (error) {
    console.error('Test script error:', error);
  }
};

main().then(() => process.exit(0)).catch(console.error);
