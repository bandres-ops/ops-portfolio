const { z } = require('zod');
const db = require('../config/database');
const { MARKETING_LEAD_RECIPIENT } = require('../config/env');
const { runWithGlobalContext } = require('../middleware/tenantContext');
const { sendMail } = require('../services/emailTransport');
const { logger } = require('../config/logger');

const text = (max) => z.string().trim().min(2).max(max);
const marketingDemoRequestValidation = {
  body: z.object({
    requestId: z.string().uuid(),
    name: text(120),
    email: z.string().trim().toLowerCase().email().max(254),
    organization: text(160),
    eventType: z.enum(['conferencia', 'festival', 'deportivo', 'religioso', 'corporativo', 'otro']),
    audienceSize: z.enum(['hasta-100', '101-1000', '1001-10000', 'mas-10000', 'por-definir']),
    planInterest: z.enum(['standard', 'pro', 'enterprise', 'por-definir']),
    eventTiming: z.enum(['proximos-3-meses', '3-6-meses', 'mas-6-meses', 'por-definir']).optional(),
    message: z.string().trim().max(1500).optional(),
    consent: z.literal(true),
    website: z.string().max(200).optional(),
  }).strict(),
};

const eventLabels = {
  conferencia: 'Conferencia o congreso', festival: 'Festival o espectáculo',
  deportivo: 'Evento deportivo', religioso: 'Peregrinación o encuentro religioso',
  corporativo: 'Evento corporativo', otro: 'Otro',
};
const sizeLabels = {
  'hasta-100': 'Hasta 100', '101-1000': '101 a 1.000',
  '1001-10000': '1.001 a 10.000', 'mas-10000': 'Más de 10.000',
  'por-definir': 'Por definir',
};
const timingLabels = {
  'proximos-3-meses': 'En los próximos 3 meses', '3-6-meses': 'En 3 a 6 meses',
  'mas-6-meses': 'Más adelante', 'por-definir': 'Por definir',
};
const systemActor = { type: 'system_auth' };

const createMarketingDemoRequest = async (req, res, next) => {
  try {
    const lead = req.body;
    // A hidden honeypot absorbs simple bots without writing or emailing their content.
    if (lead.website) return res.status(202).json({ success: true });

    const inserted = await db.withPublicQuery(
      `INSERT INTO marketing_demo_requests
       (request_key, contact_name, contact_email, organization_name, event_type,
        audience_size, plan_interest, event_timing, message)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (request_key) DO NOTHING`,
      [lead.requestId, lead.name, lead.email, lead.organization, lead.eventType,
        lead.audienceSize, lead.planInterest, lead.eventTiming || null, lead.message || null]
    );

    if (inserted.rowCount === 0) return res.status(202).json({ success: true });

    const lines = [
      'Nueva solicitud de demo desde identifikte.app',
      `Nombre: ${lead.name}`,
      `Email: ${lead.email}`,
      `Organización: ${lead.organization}`,
      `Tipo de evento: ${eventLabels[lead.eventType]}`,
      `Asistentes: ${sizeLabels[lead.audienceSize]}`,
      `Plan de interés: ${lead.planInterest}`,
      `Fecha estimada: ${timingLabels[lead.eventTiming] || 'No indicada'}`,
      `Consulta: ${lead.message || 'No indicada'}`,
      `Referencia: ${lead.requestId}`,
    ];

    let notified = false;
    try {
      await runWithGlobalContext({ actor: systemActor, reason: 'notify-marketing-demo-request' }, () => sendMail({
        to: MARKETING_LEAD_RECIPIENT,
        subject: 'Nueva solicitud de demo — Identifikte',
        text: lines.join('\n'),
        replyTo: lead.email,
        systemSender: true,
      }));
      notified = true;
    } catch (error) {
      // The lead is already saved. Email failure must never lose the inquiry.
      logger.warn({ code: error.code || 'EMAIL_DELIVERY_FAILED' }, 'Marketing demo notification failed');
    }

    try {
      await db.withGlobalQuery(
        { actor: systemActor, reason: 'record-marketing-demo-delivery' },
        `UPDATE marketing_demo_requests
         SET notification_status = $2::text,
             notification_sent_at = CASE WHEN $2::text = 'sent' THEN NOW() ELSE NULL END
         WHERE request_key = $1`,
        [lead.requestId, notified ? 'sent' : 'failed']
      );
    } catch (error) {
      logger.error({ code: error.code || 'DELIVERY_STATUS_UPDATE_FAILED' }, 'Marketing demo delivery status could not be recorded');
    }

    return res.status(202).json({ success: true });
  } catch (error) {
    return next(error);
  }
};

module.exports = { createMarketingDemoRequest, marketingDemoRequestValidation };
