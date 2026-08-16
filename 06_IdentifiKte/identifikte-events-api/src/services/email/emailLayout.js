const wrapEmailHtml = ({ title, preheader, content }) => {
  const currentYear = new Date().getFullYear();
  
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>${title || 'IdentifiKte'}</title>
    <style>
      @media only screen and (max-width: 640px) {
        .container { width: 100% !important; padding: 0 16px !important; }
        .card { padding: 32px 24px !important; border-radius: 12px !important; }
        .hero-title { font-size: 24px !important; }
        .btn { display: block !important; width: 100% !important; text-align: center !important; }
      }
    </style>
  </head>
  <body style="margin:0; padding:0; background-color:#f5f5f5; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#404040; -webkit-font-smoothing: antialiased;">
    <div style="display:none; font-size:1px; color:#f5f5f5; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden;">
      ${preheader || ''}
    </div>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f5f5f5; width:100%; table-layout:fixed;">
      <tr>
        <td align="center" style="padding:40px 0;">
          
          <table role="presentation" class="container" width="600" cellspacing="0" cellpadding="0" border="0" style="width:600px; max-width:600px; margin:0 auto;">
            
            <!-- Header -->
            <tr>
              <td align="center" style="padding-bottom:24px;">
                <h1 style="margin:0; color:#171717; font-size:28px; font-weight:800; letter-spacing:-0.5px;">IdentifiKte</h1>
              </td>
            </tr>

            <!-- Card -->
            <tr>
              <td class="card" style="background-color:#ffffff; padding:40px; border-radius:16px; box-shadow:0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -2px rgba(0,0,0,0.05); border:1px solid #e5e5e5;">
                ${content}
              </td>
            </tr>

            <!-- Help & Support -->
            <tr>
              <td style="padding-top:32px; text-align:center;">
                <p style="margin:0; color:#737373; font-size:14px; line-height:1.5;">
                  ¿Necesitás ayuda? Respondé este correo o escribinos a<br/>
                  <a href="mailto:soporte@identifikte.app" style="color:#8b5cf6; text-decoration:none; font-weight:500;">soporte@identifikte.app</a>
                </p>
              </td>
            </tr>

            <!-- Footer -->
            <tr>
              <td style="padding-top:24px; text-align:center; border-top:1px solid #d4d4d4; margin-top:32px; display:block;">
                <p style="margin:0 0 8px 0; color:#a3a3a3; font-size:12px; line-height:1.5;">
                  Recibiste este correo porque estás registrado o realizaste una operación en IdentifiKte.
                </p>
                <p style="margin:0; color:#d4d4d4; font-size:12px;">
                  &copy; ${currentYear} <a href="https://identifikte.app" style="color:#d4d4d4; text-decoration:underline;">IdentifiKte</a>. Todos los derechos reservados.
                </p>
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
