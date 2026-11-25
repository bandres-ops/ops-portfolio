export const empty = {
  payment_methods: {
    mercado_pago: { enabled: false, access_token: '', access_token_configured: false, public_key: '' },
    manual: { enabled: false, alias: '', cbu: '', owner: '', instructions: '' },
  },
  sender_name: '',
  email_sender: '',
  custom_email_message: '',
  whatsapp_enabled: false,
  logo_url: '',
  branding: {
    theme: { primary: '#00E887', secondary: '#00BEFF', accent: '#7C3AED' },
  },
};
