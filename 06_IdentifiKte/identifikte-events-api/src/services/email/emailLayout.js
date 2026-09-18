const applyEmailTheme = (content, theme = {}) => {
  const replacements = {
    '#22B982': theme.interactive?.primary,
    '#07110D': theme.interactive?.primaryText,
    '#121416': theme.surfaces?.background,
    '#1A1E1F': theme.surfaces?.surface,
    '#F5F7F6': theme.foreground?.text,
    '#A7AFAC': theme.foreground?.muted,
    '#747D79': theme.foreground?.muted,
    '#30383A': theme.borders?.default,
  };
  return Object.entries(replacements).reduce((html, [from, to]) => to ? html.replaceAll(from, to) : html, String(content || ''));
};

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const wrapEmailHtml = ({ title, preheader, content, emailBrand } = {}) => {
  const currentYear = new Date().getFullYear();
  const brand = emailBrand || {};
  const theme = brand.theme || {};
  const background = theme.surfaces?.background || '#121416';
  const surface = theme.surfaces?.surface || '#1A1E1F';
  const text = theme.foreground?.text || '#F5F7F6';
  const muted = theme.foreground?.muted || '#A7AFAC';
  const border = theme.borders?.default || '#30383A';
  const primary = theme.interactive?.primary || '#22B982';
  const logoUrl = brand.logoUrl || (process.env.FRONTEND_URL ? `${process.env.FRONTEND_URL.replace(/\/$/, '')}/identifikte-logo-fondo-oscuro.png` : 'https://identifikte.app/identifikte-logo-fondo-oscuro.png');
  const customLogo = Boolean(brand.logoUrl && !/\/(?:favicon\.svg|identifikte-[^/]+)$/.test(brand.logoUrl));
  const logoAlt = escapeHtml(brand.logoAlt || 'Identifikte');
  const eventName = escapeHtml(brand.eventName || '');
  const organizationName = escapeHtml(brand.organizationName || '');
  const footerAttribution = brand.showPlatformAttribution === false ? '' : 'Powered by IdentifiKTe';
  const themedContent = applyEmailTheme(content, theme);

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="x-apple-disable-message-reformatting" /><title>${escapeHtml(title || 'IdentifiKte')}</title><style>@media only screen and (max-width:640px){.container{width:100%!important;padding:0 16px!important}.card{padding:32px 24px!important;border-radius:12px!important}.btn{display:block!important;width:100%!important;text-align:center!important}}</style></head>
<body style="margin:0;padding:0;background-color:${background};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${text};-webkit-font-smoothing:antialiased;"><div style="display:none;font-size:1px;color:${background};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(preheader || '')}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${background};width:100%;table-layout:fixed;"><tr><td align="center" style="padding:40px 0;"><table role="presentation" class="container" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px;max-width:600px;margin:0 auto;"><tr><td align="center" style="padding-bottom:32px;">${customLogo ? `<table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto;"><tr><td width="88" height="88" align="center" valign="middle" style="width:88px;height:88px;border-radius:50%;background-color:${surface};border:2px solid ${border};padding:4px;"><img src="${escapeHtml(logoUrl)}" alt="${logoAlt}" width="80" height="80" style="display:block;width:80px;height:80px;object-fit:cover;border-radius:50%;border:0;outline:none;text-decoration:none;" /></td></tr></table>` : `<img src="${escapeHtml(logoUrl)}" alt="${logoAlt}" style="display:block;width:auto;max-width:180px;height:auto;max-height:72px;border:0;outline:none;text-decoration:none;" />`}${eventName ? `<p style="margin:12px 0 0 0;color:${text};font-size:16px;font-weight:700;">${eventName}</p>` : ''}${organizationName ? `<p style="margin:4px 0 0 0;color:${muted};font-size:12px;">Organizado por ${organizationName}</p>` : ''}</td></tr><tr><td class="card" style="background-color:${surface};padding:40px;border-radius:16px;border:1px solid ${border};">${themedContent}</td></tr><tr><td style="padding-top:32px;text-align:center;"><p style="margin:0 0 16px 0;color:${muted};font-size:14px;line-height:1.5;">¿Necesitás ayuda? Respondé este correo o escribinos a<br/><a href="mailto:soporte@identifikte.app" style="color:${primary};text-decoration:none;font-weight:500;">soporte@identifikte.app</a></p><div style="border-top:1px solid ${border};padding-top:24px;margin-top:16px;"><p style="margin:0 0 8px 0;color:${muted};font-size:12px;line-height:1.5;">Recibiste este correo porque estás registrado o realizaste una operación en IdentifiKte.</p><p style="margin:0;color:${muted};font-size:12px;">${footerAttribution ? `${footerAttribution} · ` : ''}&copy; ${currentYear} <a href="https://identifikte.app" style="color:${muted};text-decoration:underline;">Identifikte</a>. Todos los derechos reservados.</p></div></td></tr></table></td></tr></table></body></html>`;
};

module.exports = { wrapEmailHtml, applyEmailTheme };
