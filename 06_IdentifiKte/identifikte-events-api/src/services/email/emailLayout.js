const wrapEmailHtml = ({ title, preheader, content }) => {
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="x-apple-disable-message-reformatting" />
    <title>${title || 'IdentifiKte Events'}</title>
    <style>
      @media only screen and (max-width: 640px) {
        .container { width: 100% !important; }
        .content { padding: 24px 18px !important; }
        .hero { font-size: 28px !important; line-height: 1.15 !important; }
        .qr-box img { width: 220px !important; height: 220px !important; }
      }
    </style>
  </head>
  <body style="margin:0; padding:0; background:#f3f4f6; font-family:Arial,Helvetica,sans-serif; color:#111827;">
    <div style="display:none; font-size:1px; color:#f3f4f6; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden;">
      ${preheader || ''}
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f3f4f6; width:100%;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" class="container" width="640" cellspacing="0" cellpadding="0" border="0" style="width:640px; max-width:640px;">
            ${content}
            <tr>
              <td style="padding:24px 32px; text-align:center; color:#6b7280; font-size:12px; line-height:1.6;">
                <p style="margin:0 0 8px 0;">Recibes este correo porque tienes una cuenta o realizaste una transaccion en IdentifiKte Events.</p>
                <p style="margin:0;">&copy; ${new Date().getFullYear()} IdentifiKte. Todos los derechos reservados.</p>
                <p style="margin:8px 0 0 0;">Por favor, no respondas a este correo automatizado.</p>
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
