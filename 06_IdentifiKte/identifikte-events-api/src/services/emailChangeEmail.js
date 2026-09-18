const { AppError } = require('../middleware/errorHandler');
const { sendMail } = require('./emailTransport');
const { enqueueEmailJob, EMAIL_JOB_TYPES } = require('./emailJobQueue');
const { wrapEmailHtml } = require('./email/emailLayout');

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const contentFor = ({ kind, fullName, newEmail, cancelUrl }) => {
  const greeting = `Hola, ${escapeHtml(fullName || 'usuario')}.`;
  if (kind === 'requested') return {
    subject: 'Alerta de seguridad: solicitaste cambiar tu correo',
    text: [`Hola, ${fullName || 'usuario'}.`, '', `Se solicitó cambiar el correo de tu cuenta de IdentifiKte a ${newEmail}.`, 'Todavía no se modificó nada: solo se completará si se confirma la nueva dirección.', '', '¿No fuiste vos? Cancelá el cambio de inmediato:', cancelUrl, '', 'Como medida de seguridad, revisá tu contraseña y las sesiones activas.'].join('\n'),
    html: `<h2 style="margin:0 0 24px;font-size:24px;color:#F5F7F6;">Solicitud de cambio de correo</h2><p style="margin:0 0 16px;font-size:16px;line-height:24px;color:#A7AFAC;">${greeting}</p><p style="margin:0 0 16px;font-size:16px;line-height:24px;color:#A7AFAC;">Se solicitó cambiar el correo de tu cuenta a <strong>${escapeHtml(newEmail)}</strong>.</p><p style="margin:0 0 28px;font-size:16px;line-height:24px;color:#A7AFAC;">Todavía no se modificó nada: el cambio solo se completa al confirmar la nueva dirección.</p><a href="${escapeHtml(cancelUrl)}" style="display:inline-block;background:#E5484D;color:#fff;padding:12px 20px;border-radius:8px;font-weight:700;text-decoration:none;">No fui yo: cancelar cambio</a><p style="margin:28px 0 0;font-size:13px;line-height:20px;color:#747D79;">Si no reconocés esta solicitud, también te recomendamos cambiar tu contraseña.</p>`,
  };
  return {
    subject: 'Tu correo de IdentifiKte fue actualizado',
    text: [`Hola, ${fullName || 'usuario'}.`, '', `El correo de tu cuenta fue actualizado a ${newEmail}.`, 'Por seguridad, cerramos todas las sesiones activas. Volvé a iniciar sesión con tu nueva dirección.', '', '¿No fuiste vos? Restablecé tu contraseña inmediatamente.'].join('\n'),
    html: `<h2 style="margin:0 0 24px;font-size:24px;color:#F5F7F6;">Correo actualizado</h2><p style="margin:0 0 16px;font-size:16px;line-height:24px;color:#A7AFAC;">${greeting}</p><p style="margin:0 0 16px;font-size:16px;line-height:24px;color:#A7AFAC;">El correo de tu cuenta fue actualizado a <strong>${escapeHtml(newEmail)}</strong>.</p><p style="margin:0;font-size:16px;line-height:24px;color:#A7AFAC;">Por seguridad, cerramos las sesiones activas. Volvé a iniciar sesión con tu nueva dirección.</p>`,
  };
};

const sendEmailChangeNotification = async (payload) => {
  const to = String(payload?.to || '').trim().toLowerCase();
  if (!to || !payload?.kind) throw new AppError('Faltan datos para notificar el cambio de correo', 400, 'EMAIL_CHANGE_NOTIFICATION_DATA_REQUIRED');
  const content = contentFor(payload);
  return sendMail({ to, subject: content.subject, text: content.text, html: wrapEmailHtml({ title: content.subject, preheader: content.subject, content: content.html }), systemSender: true });
};

const queueEmailChangeNotification = async ({ to, kind, fullName, newEmail, cancelUrl, organizationId }, { client, correlationId } = {}) => (
  enqueueEmailJob({
    client,
    jobType: EMAIL_JOB_TYPES.EMAIL_CHANGE_NOTIFICATION,
    recipientEmail: to,
    payload: { to, kind, fullName, newEmail, cancelUrl },
    correlationId,
    organizationId: organizationId || '00000000-0000-0000-0000-000000000001',
  })
);

module.exports = { sendEmailChangeNotification, queueEmailChangeNotification, contentFor };
