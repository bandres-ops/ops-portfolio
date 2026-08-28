const { tenantStore } = require('../middleware/tenantContext');
const snapshotService = require('../services/postEventReportSnapshotService');
const { renderReportHtml } = require('../services/postEventReportRenderer');
const { AppError } = require('../middleware/errorHandler');

const organizationIdFromRequest = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;
const scope = (req) => ({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId });

const listSnapshots = async (req, res, next) => { try { res.json({ success: true, data: { snapshots: await snapshotService.listSnapshots(...Object.values(scope(req))) } }); } catch (error) { next(error); } };
const createSnapshot = async (req, res, next) => { try { const snapshot = await snapshotService.generateSnapshot({ ...scope(req), actorId: req.user?.id || null, force: req.body?.force === true }); res.status(201).json({ success: true, data: { snapshot } }); } catch (error) { next(error); } };
const getSnapshot = async (req, res, next) => { try { const snapshot = await snapshotService.getSnapshot(...Object.values(scope(req)), req.params.snapshotId); if (!snapshot) throw new AppError('Informe post-evento no encontrado', 404, 'NOT_FOUND'); res.json({ success: true, data: { snapshot } }); } catch (error) { next(error); } };
const previewSnapshot = async (req, res, next) => { try { const snapshot = await snapshotService.getSnapshot(...Object.values(scope(req)), req.params.snapshotId); if (!snapshot) throw new AppError('Informe post-evento no encontrado', 404, 'NOT_FOUND'); res.type('html').send(renderReportHtml(snapshot)); } catch (error) { next(error); } };
const downloadSnapshot = async (req, res, next) => { try { const snapshot = await snapshotService.getSnapshot(...Object.values(scope(req)), req.params.snapshotId); if (!snapshot) throw new AppError('Informe post-evento no encontrado', 404, 'NOT_FOUND'); const safeName = String(snapshot.event.name || 'evento').normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'evento'; res.setHeader('Content-Disposition', `attachment; filename="informe-post-evento-${safeName}-v${snapshot.snapshotVersion}.html"`); res.type('html').send(renderReportHtml(snapshot)); } catch (error) { next(error); } };

module.exports = { listSnapshots, createSnapshot, getSnapshot, previewSnapshot, downloadSnapshot };
