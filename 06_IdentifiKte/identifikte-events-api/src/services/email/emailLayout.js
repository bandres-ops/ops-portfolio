const wrapEmailHtml = ({ title, preheader, content }) => {
  const currentYear = new Date().getFullYear();
  // Using a fallback URL in case FRONTEND_URL doesn't point to where the logo is
  const logoUrl = process.env.FRONTEND_URL 
    ? `${process.env.FRONTEND_URL.replace(/\/$/, '')}/identifikte-logo-fondo-oscuro.png`
    : 'https://identifikte.app/identifikte-logo-fondo-oscuro.png';

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>\${title || 'IdentifiKte'}</title>
    <style>
      @media only screen and (max-width: 640px) {
        .container { width: 100% !important; padding: 0 16px !important; }
        .card { padding: 32px 24px !important; border-radius: 12px !important; }
        .btn { display: block !important; width: 100% !important; text-align: center !important; }
      }
    </style>
  </head>
  <body style="margin:0; padding:0; background-color:#121416; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#F5F7F6; -webkit-font-smoothing: antialiased;">
    <div style="display:none; font-size:1px; color:#121416; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden;">
      ${preheader || ''}
    </div>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#121416; width:100%; table-layout:fixed;">
      <tr>
        <td align="center" style="padding:40px 0;">
          
          <table role="presentation" class="container" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px; max-width:600px; margin:0 auto;">
            
            <!-- Header with Logo -->
            <tr>
              <td align="center" style="padding-bottom:32px;">
                <img src="${logoUrl}" alt="Identifikte" width="180" style="display:block; max-width:180px; height:auto; border:0;" />
              </td>
            </tr>

            <!-- Card -->
            <tr>
              <td class="card" style="background-color:#1A1E1F; padding:40px; border-radius:16px; border:1px solid #30383A;">
                ${content}
              </td>
            </tr>

            <!-- Footer & Support -->
            <tr>
              <td style="padding-top:32px; text-align:center;">
                <p style="margin:0 0 16px 0; color:#A7AFAC; font-size:14px; line-height:1.5;">
                  ¿Necesitás ayuda? Respondé este correo o escribinos a<br/>
                  <a href="mailto:soporte@identifikte.app" style="color:#22B982; text-decoration:none; font-weight:500;">soporte@identifikte.app</a>
                </p>
                <div style="border-top:1px solid #30383A; padding-top:24px; margin-top:16px;">
                  <p style="margin:0 0 8px 0; color:#747D79; font-size:12px; line-height:1.5;">
                    Recibiste este correo porque estás registrado o realizaste una operación en IdentifiKte.
                  </p>
                  <p style="margin:0; color:#747D79; font-size:12px;">
                    &copy; ${currentYear} <a href="https://identifikte.app" style="color:#747D79; text-decoration:underline;">IdentifiKte</a>. Todos los derechos reservados.
                  </p>
                </div>
              </td>
            </tr>
            
          </table>
          
        </td>
      </tr>
    </table>
  </body>
</html>`;
};

module.exports = {
  wrapEmailHtml,
};
