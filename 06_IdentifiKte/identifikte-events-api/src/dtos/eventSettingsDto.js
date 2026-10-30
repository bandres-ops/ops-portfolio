// Event settings contain three different audiences. Keep these projections
// explicit: raw settings must never be serialized directly to an API client.
const PUBLIC_SETTING_KEYS = [
  'coverImage',
  'coverUrl',
  'logo_url',
  'whatsapp',
  'support_whatsapp',
  'email',
  'whatsapp_enabled',
  'allow_offline_payments',
  'branding',
  'ticket_pricing_mode',
  'ticket_types',
];

const pick = (source, keys) => Object.fromEntries(
  keys.filter((key) => source?.[key] !== undefined).map((key) => [key, source[key]])
);

const toPublicBranding = (branding = {}) => {
  const result = pick(branding, ['logo_url', 'logoUrl', 'image_url', 'imageUrl', 'cover_url', 'coverUrl', 'favicon_url', 'faviconUrl', 'favicon']);
  const theme = pick(branding.theme || branding, ['primary', 'secondary', 'accent', 'background', 'surface', 'text']);
  if (Object.keys(theme).length) result.theme = theme;
  const configuredSocialLinks = branding.social_links && typeof branding.social_links === 'object' && !Array.isArray(branding.social_links)
    ? pick(branding.social_links, ['website', 'instagram', 'facebook', 'youtube', 'tiktok', 'linkedin', 'x', 'twitter'])
    : {};
  const socialLinks = Object.fromEntries(Object.entries(configuredSocialLinks).flatMap(([channel, value]) => {
    if (typeof value !== 'string' || value.length > 2048) return [];
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) ? [[channel, url.toString()]] : [];
    } catch {
      return [];
    }
  }));
  if (Object.keys(socialLinks).length) result.social_links = socialLinks;
  return result;
};

const projectPaymentMethods = (settings = {}) => {
  const paymentMethods = settings.payment_methods || {};
  const result = {};

  if (paymentMethods.mercado_pago && typeof paymentMethods.mercado_pago === 'object') {
    result.mercado_pago = pick(paymentMethods.mercado_pago, ['enabled', 'public_key']);
  }
  if (paymentMethods.manual && typeof paymentMethods.manual === 'object') {
    result.manual = pick(paymentMethods.manual, ['enabled', 'alias', 'cbu', 'owner', 'instructions']);
  }

  return Object.keys(result).length ? result : undefined;
};

const toPublicEventSettings = (settings = {}) => {
  const result = pick(settings, PUBLIC_SETTING_KEYS);
  if (settings.branding && typeof settings.branding === 'object') result.branding = toPublicBranding(settings.branding);
  const paymentMethods = projectPaymentMethods(settings);
  if (paymentMethods) result.payment_methods = paymentMethods;
  return result;
};

const toAdminEventSettings = (settings = {}, { canManagePayments = false, ticketSoldCounts = {} } = {}) => {
  const result = pick(settings, [
    'capacity', 'price', 'email_sender', 'sender_name', 'custom_email_message', 'coverUrl', 'coverImage',
    'allow_offline_payments', 'logo_url', 'whatsapp_enabled', 'branding',
    'email', 'whatsapp', 'support_whatsapp', 'discoverable', 'ticket_pricing_mode',
    'ticket_types', 'pricing_estimate_method',
  ]);
  if (Array.isArray(result.ticket_types)) result.ticket_types = result.ticket_types.map((ticket) => ({ ...ticket, soldCount: Number(ticketSoldCounts[ticket.name] ?? ticket.soldCount ?? 0) }));
  if (settings.branding && typeof settings.branding === 'object') result.branding = toPublicBranding(settings.branding);

  if (canManagePayments) {
    const paymentMethods = projectPaymentMethods(settings);
    if (paymentMethods) {
      result.payment_methods = paymentMethods;
      const accessToken = settings.payment_methods?.mercado_pago?.access_token;
      if (paymentMethods.mercado_pago) {
        paymentMethods.mercado_pago.access_token_configured = Boolean(accessToken);
      }
    }
  }

  return result;
};

const toAdminEventDto = (event = {}, options) => ({
  ...pick(event, [
    'id', 'name', 'slug', 'description', 'start_date', 'end_date', 'location',
    'status', 'admin_id', 'superadmin_id', 'organization_id',
    'registration_mode', 'created_at', 'updated_at', 'occupied_spots',
  ]),
  settings: toAdminEventSettings(event.settings || {}, options),
});

module.exports = {
  toPublicEventSettings,
  toAdminEventSettings,
  toAdminEventDto,
  toPublicBranding,
};
