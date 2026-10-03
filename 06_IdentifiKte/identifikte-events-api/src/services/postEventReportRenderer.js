const { REPORT_TEMPLATE_VERSION } = require('./postEventReportSnapshotService');

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const number = (value) => value == null ? '—' : new Intl.NumberFormat('es-AR').format(Number(value));
const percent = (value) => value == null ? '—' : `${(Number(value) * 100).toFixed(1)}%`;
const money = (minor, currency) => minor == null ? '—' : new Intl.NumberFormat('es-AR', { style: 'currency', currency: currency || 'ARS' }).format(Number(minor) / 100);

const metric = (label, value) => `<div class="metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
const section = (title, body) => `<section><h2>${escapeHtml(title)}</h2>${body}</section>`;

const renderReportHtml = (snapshot) => {
  const report = snapshot.report || {};
  const event = report.event || {};
  const registration = report.registration || {};
  const attendance = report.attendance || {};
  const finance = report.finance || {};
  const operations = report.operations?.summary || {};
  const branding = snapshot.branding || {};
  const colors = branding.theme || {};
  const currencies = finance.currencies || [];
  const financeBody = finance.status === 'NOT_APPLICABLE'
    ? '<p class="muted">Este evento no tiene operación financiera aplicable.</p>'
    : `${currencies.length
      ? currencies.map((item) => `<div class="currency-group"><h3>${escapeHtml(item.currency || 'ARS')}</h3><div class="metrics">${metric('Ventas brutas de entradas', money(item.ticketSalesGrossMinor, item.currency))}${metric('Reembolsos', money(item.refundsMinor, item.currency))}${metric('Ventas netas de entradas', money(item.ticketSalesNetMinor, item.currency))}</div></div>`).join('')
      : `<div class="metrics">${metric('Ventas brutas de entradas', money(0, event.currency || 'ARS'))}${metric('Reembolsos', money(0, event.currency || 'ARS'))}${metric('Ventas netas de entradas', money(0, event.currency || 'ARS'))}</div>`}${finance.status === 'PARTIAL' ? '<p class="quality">Datos financieros parciales.</p>' : ''}`;
  const opsBody = Object.keys(operations).length
    ? `<div class="metrics">${metric('Disponibilidad staff', percent(operations.staff?.availabilityRatio))}${metric('Disponibilidad GPS', percent(operations.gps?.gpsUptimeRatio))}${metric('Checkpoints', percent(operations.checkpoints?.completionRatio))}${metric('Incidentes', number(operations.incidents?.total))}</div>`
    : '<p class="muted">No hay resumen operacional finalizado para este evento.</p>';
  const quality = report.dataQuality?.status === 'PARTIAL' ? `<div class="quality"><strong>Datos parciales</strong><p>Algunas secciones tienen cobertura parcial. Las métricas muestran su calidad de origen.</p></div>` : '';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(event.name || snapshot.event?.name || 'Informe post-evento')}</title><style>:root{--primary:${escapeHtml(colors.primary || '#16c784')};--ink:${escapeHtml(colors.text || '#17202a')};--surface:${escapeHtml(colors.surface || '#f7f9fa')};--muted:#637083}*{box-sizing:border-box}body{margin:0;background:#fff;color:var(--ink);font:14px/1.5 Inter,Arial,sans-serif}main{max-width:920px;margin:0 auto;padding:48px 56px}header{border-bottom:4px solid var(--primary);padding-bottom:28px;margin-bottom:32px}h1{font-size:34px;line-height:1.1;margin:10px 0}h2{font-size:18px;margin:0 0 14px;border-bottom:1px solid #dfe5ea;padding-bottom:8px}.eyebrow{color:var(--primary);font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase}.muted{color:var(--muted)}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}.metric{background:var(--surface);padding:16px;border-radius:8px}.metric span{display:block;color:var(--muted);font-size:12px}.metric strong{display:block;font-size:20px;margin-top:6px}.quality{background:#fff8e6;border-left:4px solid #d99a00;padding:12px 16px;margin-top:18px}@media print{main{padding:24px}section{break-inside:avoid}}footer{margin-top:42px;padding-top:16px;border-top:1px solid #dfe5ea;color:var(--muted);font-size:11px}</style></head><body><main><header><div class="eyebrow">${escapeHtml(branding.source === 'IDENTIFIKTE' ? 'IdentifiKTe' : branding.organizationName || 'Informe post-evento')}</div><h1>${escapeHtml(event.name || 'Evento')}</h1><p class="muted">${escapeHtml(snapshot.organizationName || event.organizationName || '')} · ${escapeHtml(event.timezone || 'UTC')} · Generado ${escapeHtml(snapshot.finalizedAt || report.generatedAt || '')}</p></header>${section('Resumen ejecutivo', `<div class="metrics">${metric('Registraciones válidas', number(registration.eligible))}${metric('Asistentes', number(attendance.uniqueCheckedInRegistrations))}${metric('Tasa de asistencia', percent(attendance.attendanceRate))}${metric('Pico de check-in', number(attendance.checkinPeak?.peakCount))}</div>`)}${section('Registraciones y asistencia', `<div class="metrics">${metric('Enviadas', number(registration.submitted))}${metric('Aprobadas', number(registration.approved))}${metric('Elegibles', number(registration.eligible))}${metric('Check-in confirmado', number(attendance.uniqueCheckedInRegistrations))}</div><p class="muted">Pico de check-in en intervalos canónicos de ${escapeHtml(attendance.checkinPeak?.bucketMinutes || 15)} minutos.</p>`)}${section('Finanzas', financeBody)}${section('Resumen operacional', opsBody)}${quality}<footer>${escapeHtml(branding.brandingOwnerName || 'IdentifiKTe')} · Versión de plantilla ${escapeHtml(REPORT_TEMPLATE_VERSION)}</footer></main></body></html>`;
};

module.exports = { escapeHtml, renderReportHtml };
