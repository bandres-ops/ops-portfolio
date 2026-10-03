const { ADMIN_FRONTEND_URL, FRONTEND_URL } = require('../config/env');

const TEMPLATE_VERSION = 'post-event-report-email.v1';

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const number = (value) => Number.isFinite(Number(value)) ? new Intl.NumberFormat('es-AR').format(Number(value)) : '—';
const percent = (value) => Number.isFinite(Number(value)) ? `${new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 1 }).format(Number(value))}` : '—';

const buildReportLink = (eventId) => `${String(ADMIN_FRONTEND_URL || FRONTEND_URL || '').replace(/\/$/, '')}/event/${encodeURIComponent(eventId)}/reports?tab=post-event`;

const buildEmail = ({ snapshot, recipientName }) => {
  const report = snapshot.report || {};
  const registration = report.registration || {};
  const attendance = report.attendance || {};
  const peak = attendance.checkinPeak || {};
  const finance = report.finance || {};
  const branding = snapshot.branding || {};
  const eventName = snapshot.event?.name || report.event?.name || 'Evento';
  const qualityNote = snapshot.qualityStatus === 'PARTIAL'
    ? 'El informe contiene datos parciales identificados en la calidad del reporte.'
    : 'El informe fue generado a partir de datos consolidados del evento.';
  const link = buildReportLink(snapshot.eventId);
  const primary = branding.theme?.brand?.primary || '#00E887';
  const safeName = escapeHtml(recipientName || 'organizador');
  const safeEventName = escapeHtml(eventName);
  const safeQuality = escapeHtml(qualityNote);
  const safeLink = escapeHtml(link);
  const financeLines = finance.status === 'COMPLETE' && Array.isArray(finance.currencies)
    ? finance.currencies.map((item) => `<li>Finanzas (${escapeHtml(item.currency || 'ARS')}): ${escapeHtml(number(item.ticketSalesNetMinor / 100))} ${escapeHtml(item.currency || 'ARS')}</li>`).join('')
    : '';
  const financeText = finance.status === 'COMPLETE' && Array.isArray(finance.currencies)
    ? finance.currencies.map((item) => `Finanzas (${item.currency || 'ARS'}): ${number(item.ticketSalesNetMinor / 100)} ${item.currency || 'ARS'}`)
    : [];
  const text = [
    `Hola ${recipientName || 'organizador'},`,
    `El informe post-evento de ${eventName} ya está listo.`,
    `Registrados: ${number(registration.eligible)}`,
    `Asistencia: ${percent(attendance.attendanceRate)}`,
    `Pico de check-in: ${number(peak.peakCount)} / ${peak.bucketMinutes || 15} min`,
    ...financeText,
    qualityNote,
    `Ver informe: ${link}`,
  ].join('\n');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Informe post-evento — ${safeEventName}</title></head><body style="margin:0;background:#101314;color:#eef3f1;font-family:Arial,sans-serif"><div style="max-width:640px;margin:0 auto;padding:32px 20px"><div style="border:1px solid #2b3431;border-radius:16px;background:#171c1b;padding:28px"><p style="margin:0 0 10px;color:${escapeHtml(primary)};font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase">Informe post-evento</p><h1 style="margin:0 0 10px;font-size:24px">${safeEventName}</h1><p style="margin:0 0 24px;color:#b8c4bf">Hola ${safeName}, el informe histórico del evento ya está disponible.</p><ul style="padding-left:20px;line-height:1.8;color:#dce5e1"><li>Registrados: <strong>${escapeHtml(number(registration.eligible))}</strong></li><li>Asistencia: <strong>${escapeHtml(percent(attendance.attendanceRate))}</strong></li><li>Pico de check-in: <strong>${escapeHtml(number(peak.peakCount))} / ${escapeHtml(peak.bucketMinutes || 15)} min</strong></li>${financeLines}</ul><p style="margin:22px 0;color:#b8c4bf">${safeQuality}</p><a href="${safeLink}" style="display:inline-block;background:${escapeHtml(primary)};color:#06100c;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:10px">Ver informe</a><p style="margin:24px 0 0;color:#7f8e88;font-size:12px">El enlace requiere ingresar a IdentifiKTe. No se enviaron datos individuales de participantes, ubicaciones GPS ni credenciales.</p></div></div></body></html>`;
  return { subject: `Informe post-evento — ${eventName}`, text, html, templateVersion: TEMPLATE_VERSION };
};

module.exports = { TEMPLATE_VERSION, buildEmail, escapeHtml };
