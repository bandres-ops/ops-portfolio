const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const db = require('../config/database');
const summaryService = require('../services/operationalSummaryService');

const organizationIdFromRequest = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;
const eventIdFromRequest = (req) => req.params.eventId;

const getOperationalSummary = async (req, res, next) => {
  try { res.json({ success: true, data: await summaryService.getOperationalSummary({ organizationId: organizationIdFromRequest(req), eventId: eventIdFromRequest(req) }) }); } catch (error) { next(error); }
};

const getOperationalSummaryStatus = async (req, res, next) => {
  try { res.json({ success: true, data: await summaryService.status({ organizationId: organizationIdFromRequest(req), eventId: eventIdFromRequest(req) }) }); } catch (error) { next(error); }
};

const getOperationalSummarySnapshots = async (req, res, next) => {
  try {
    const organizationId = organizationIdFromRequest(req);
    const eventId = eventIdFromRequest(req);
    const history = await db.withTenantTransaction(organizationId, (client) => summaryService.getSnapshotHistory(organizationId, eventId, client));
    res.json({ success: true, data: { snapshots: history.map(summaryService.serializeSnapshot) } });
  } catch (error) { next(error); }
};

const getOperationalSummarySnapshot = async (req, res, next) => {
  try {
    const organizationId = organizationIdFromRequest(req);
    const row = await db.withTenantTransaction(organizationId, (client) => client.query('SELECT * FROM operational_analytics_snapshots WHERE organization_id = $1 AND event_id = $2 AND id = $3 LIMIT 1', [organizationId, eventIdFromRequest(req), req.params.snapshotId]).then((result) => result.rows[0] || null));
    if (!row) throw new AppError('Resumen operacional no encontrado', 404, 'NOT_FOUND');
    res.json({ success: true, data: { snapshot: summaryService.serializeSnapshot(row) } });
  } catch (error) { next(error); }
};

const finalizeOperationalSummary = async (req, res, next) => {
  try {
    const result = await summaryService.finalize({ organizationId: organizationIdFromRequest(req), eventId: eventIdFromRequest(req), actorId: req.user?.id || null });
    res.status(result.status === 'FINALIZED' ? 200 : 409).json({ success: true, data: result });
  } catch (error) { next(error); }
};

const recomputeOperationalSummary = async (req, res, next) => {
  try {
    const reason = String(req.body?.reason || '').toUpperCase();
    if (!['LATE_DATA', 'DATA_CORRECTION', 'ADMIN_RECOMPUTE', 'METRIC_FIX'].includes(reason)) throw new AppError('Motivo de recomputación no permitido', 400, 'INVALID_RECOMPUTE_REASON');
    const result = await summaryService.finalize({ organizationId: organizationIdFromRequest(req), eventId: eventIdFromRequest(req), actorId: req.user?.id || null, reason, recompute: true });
    res.json({ success: true, data: result });
  } catch (error) { next(error); }
};

const csvCell = (value) => {
  const text = value == null ? '' : String(value);
  return `"${text.replaceAll('"', '""')}"`;
};
const summaryCsv = (snapshot) => {
  const rows = [['Sección', 'Métrica', 'Valor', 'Numerador', 'Denominador']];
  const sections = snapshot.payload?.summary || {};
  Object.entries(sections).forEach(([section, values]) => Object.entries(values || {}).filter(([key, value]) => !['warnings', 'window', 'dataQuality'].includes(key) && (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean')).forEach(([key, value]) => rows.push([section, key, value, '', ''])));
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
};

const exportOperationalSummary = async (req, res, next) => {
  try {
    const organizationId = organizationIdFromRequest(req);
    const row = await db.withTenantTransaction(organizationId, (client) => summaryService.getCurrentSnapshot(organizationId, eventIdFromRequest(req), client));
    if (!row || row.status !== 'FINALIZED') throw new AppError('El resumen operacional todavía no está finalizado', 409, 'SUMMARY_NOT_FINALIZED');
    const safeName = String(row.payload?.event?.name || 'evento').normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'evento';
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="identifikte-operational-summary-${safeName}-${new Date(row.generated_at).toISOString().slice(0, 10)}.csv"`);
    res.send(summaryCsv(row));
  } catch (error) { next(error); }
};

module.exports = { getOperationalSummary, getOperationalSummaryStatus, getOperationalSummarySnapshots, getOperationalSummarySnapshot, finalizeOperationalSummary, recomputeOperationalSummary, exportOperationalSummary };
