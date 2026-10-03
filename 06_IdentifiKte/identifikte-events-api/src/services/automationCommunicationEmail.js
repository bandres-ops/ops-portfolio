const { FRONTEND_URL } = require('../config/env');
const { AppError } = require('../middleware/errorHandler');
const { sendMail } = require('./emailTransport');
const StorageFactory = require('./storage/StorageFactory');
const { wrapEmailHtml } = require('./email/emailLayout');
const { getQrKey } = require('./registrationQrCode');

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' });
};

const formatMoney = (value, currency = 'ARS') => new Intl.NumberFormat('es-AR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(value || 0));
const formatMoneyBuckets = (value, currency, buckets, field) => buckets?.length > 1
  ? buckets.map((bucket) => `${formatMoney(bucket[field], bucket.currency)} ${bucket.currency}`).join(' · ')
  : formatMoney(value, currency || buckets?.[0]?.currency || 'ARS');
const publicBaseUrl = () => String(FRONTEND_URL || '').replace(/\/$/, '');
const locationText = (location) => {
  if (!location) return null;
  if (typeof location === 'string') return location.trim() || null;
  return [location.name, location.address, location.city, location.state].map((part) => String(part || '').trim()).filter(Boolean).join(' · ') || null;
};

const buildPending = ({ registration, event }) => {
  const eventName = String(event.name || 'tu evento');
  const amount = formatMoney(registration.buyer_total ?? registration.ticket_price ?? 0, registration.currency || 'ARS');
  const eventDate = formatDate(event.start_date);
  const lines = [
    `Hola, ${registration.full_name || 'participante'}.`,
    '',
    `Tu pago de ${amount} para ${eventName} sigue pendiente.`,
    eventDate ? `Fecha del evento: ${eventDate}.` : null,
    '',
    'Podés retomar el pago desde tu cuenta. Si ya pagaste, no es necesario hacer nada: actualizaremos el estado cuando se acredite.',
    `${publicBaseUrl()}/wallet`,
  ].filter(Boolean);
  return { subject: `Pago pendiente: ${eventName}`, text: lines.join('\n'), html: `<h2>Pago pendiente</h2><p>Hola, ${escapeHtml(registration.full_name || 'participante')}.</p><p>Tu pago de <strong>${escapeHtml(amount)}</strong> para <strong>${escapeHtml(eventName)}</strong> sigue pendiente.</p>${eventDate ? `<p>Fecha del evento: ${escapeHtml(eventDate)}</p>` : ''}<p>Podés retomar el pago desde tu cuenta.</p><p><a href="${escapeHtml(`${publicBaseUrl()}/wallet`)}">Ver estado del pago</a></p>` };
};

const buildPreEvent = ({ registration, event }) => {
  const eventName = String(event.name || 'tu evento');
  const date = formatDate(event.start_date);
  const location = locationText(event.location);
  const report = [`Evento: ${eventName}`, date ? `Fecha: ${date}` : null, location ? `Ubicación: ${location}` : null].filter(Boolean).join('\n');
  return { subject: `Recordatorio: ${eventName}`, text: [`Hola, ${registration.full_name || 'participante'}.`, '', `Tu evento se acerca.`, '', report, '', `Ver mi entrada: ${publicBaseUrl()}/wallet`].join('\n'), html: `<h2>Tu evento se acerca</h2><p>Hola, ${escapeHtml(registration.full_name || 'participante')}.</p><p>Recordá llevar tu entrada digital para ingresar.</p><p>${escapeHtml(report).replace(/\n/g, '<br>')}</p><p><a href="${escapeHtml(`${publicBaseUrl()}/wallet`)}">Ver mi entrada</a></p>` };
};

const buildSummary = ({ event, summary }) => {
  const reportUrl = `${publicBaseUrl()}/event/${event.id}/reports`;
  const attendanceRate = summary.entriesIssued > 0 ? `${(summary.checkIns / summary.entriesIssued * 100).toFixed(1)}%` : '—';
  const rows = [
    ['Entradas emitidas', summary.entriesIssued], ['Pagadas', summary.paidEntries], ['Manuales', summary.manualEntries],
    ['Cortesías', summary.complimentaryEntries], ['Presentes', summary.checkIns], ['No asistieron', Math.max(summary.entriesIssued - summary.checkIns, 0)],
    ['Asistencia', attendanceRate], ['Recaudación confirmada', formatMoneyBuckets(summary.revenue, summary.currency, summary.totalsByCurrency, 'revenue')], ['Pendiente', formatMoney(summary.pending)],
    ['Reembolsos', summary.refunds], ['Ticket promedio', formatMoneyBuckets(summary.averageTicket, summary.currency, summary.totalsByCurrency, 'averageTicket')],
  ];
  return { subject: `Resumen de evento: ${event.name}`, text: [`Tu evento finalizó: ${event.name}`, '', ...rows.map(([label, value]) => `${label}: ${value}`), '', `Ver reporte completo: ${reportUrl}`].join('\n'), html: `<h2>Tu evento finalizó</h2><p><strong>${escapeHtml(event.name)}</strong></p><table>${rows.map(([label, value]) => `<tr><td>${escapeHtml(label)}</td><td><strong>${escapeHtml(value)}</strong></td></tr>`).join('')}</table><p><a href="${escapeHtml(reportUrl)}">Ver reporte completo</a></p>` };
};

const buildRefundOrChargeback = ({ registration, event, transitionType, amount }) => {
  const chargeback = transitionType === 'CHARGEBACK';
  const eventName = String(event.name || 'tu evento');
  const formattedAmount = formatMoney(amount ?? registration.buyer_total ?? registration.ticket_price ?? 0, registration.currency || 'ARS');
  const title = chargeback ? 'Tu pago fue revertido' : 'Tu entrada fue reembolsada';
  const body = chargeback
    ? 'El pago asociado a tu entrada fue marcado como revertido/chargeback. Por este motivo, la entrada dejó de ser válida.'
    : `El pago de ${formattedAmount} fue reembolsado. Tu entrada ya no es válida para acceder al evento.`;
  return {
    subject: `${title}: ${eventName}`,
    text: [`Hola, ${registration.full_name || 'participante'}.`, '', title, '', `Evento: ${eventName}`, `Importe: ${formattedAmount}`, body, '', 'El tiempo de acreditación depende del medio de pago.'].join('\n'),
    html: `<h2>${escapeHtml(title)}</h2><p>Hola, ${escapeHtml(registration.full_name || 'participante')}.</p><p><strong>Evento:</strong> ${escapeHtml(eventName)}<br><strong>Importe:</strong> ${escapeHtml(formattedAmount)}</p><p>${escapeHtml(body)}</p><p>El tiempo de acreditación depende del medio de pago.</p>`,
  };
};

const buildOperational = ({ event, title, message }) => ({
  subject: `${title || 'Actualización operativa'}: ${event.name || 'evento'}`,
  text: [`Evento: ${event.name || 'evento'}`, '', title || 'Actualización operativa', '', message || 'Hay una actualización operativa para revisar.'].join('\n'),
  html: `<h2>${escapeHtml(title || 'Actualización operativa')}</h2><p><strong>${escapeHtml(event.name || 'Evento')}</strong></p><p>${escapeHtml(message || 'Hay una actualización operativa para revisar.')}</p>`,
});

const readStream = async (stream) => new Promise((resolve, reject) => {
  const chunks = [];
  stream.on('data', (chunk) => chunks.push(chunk));
  stream.on('end', () => resolve(Buffer.concat(chunks)));
  stream.on('error', reject);
});

const sendAutomationCommunicationEmail = async (payload = {}) => {
  const recipientEmail = String(payload.recipientEmail || '').trim();
  if (!recipientEmail) throw new AppError('El destinatario no tiene email válido', 400, 'RECIPIENT_MISSING_EMAIL');
  const event = payload.event || {};
  const template = payload.template;
  const content = template === 'PAYMENT_PENDING_TOO_LONG'
    ? buildPending(payload)
    : template === 'EVENT_STARTS_IN'
      ? buildPreEvent(payload)
      : template === 'EVENT_FINISHED'
        ? buildSummary(payload)
        : template === 'REFUND_OR_CHARGEBACK'
          ? buildRefundOrChargeback(payload)
          : template === 'OPERATIONAL_ALERT'
            ? buildOperational(payload)
        : null;
  if (!content) throw new AppError('Template de comunicación no soportado', 400, 'INVALID_RULE_CONFIG');
  const attachments = [];
  if (template === 'EVENT_STARTS_IN' && payload.registration?.qr_code) {
    const qrKey = getQrKey(payload.registration.qr_code);
    const qrBuffer = await readStream(await StorageFactory.getInstance().getStream(qrKey));
    attachments.push({ filename: `qr-${payload.registration.id}.png`, content: qrBuffer, cid: 'identifikte-qr', contentType: 'image/png', contentDisposition: 'inline' });
  }
  return sendMail({ to: recipientEmail, subject: content.subject, text: content.text, html: wrapEmailHtml({ title: content.subject, preheader: content.subject, content: content.html, emailBrand: payload.emailBrand }), attachments });
};

module.exports = { sendAutomationCommunicationEmail, buildPending, buildPreEvent, buildSummary, buildRefundOrChargeback, buildOperational };
