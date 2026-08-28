const { tenantStore } = require('../middleware/tenantContext');
const snapshotService = require('../services/postEventReportSnapshotService');
const artifactService = require('../services/postEventReportArtifactService');
const { AppError } = require('../middleware/errorHandler');

const organizationIdFromRequest = (req) => tenantStore.getStore()?.organizationId || req.user?.organizationId;
const scope = (req) => ({ organizationId: organizationIdFromRequest(req), eventId: req.params.eventId });

const listSnapshots = async (req, res, next) => { try { res.json({ success: true, data: { snapshots: await snapshotService.listSnapshots(...Object.values(scope(req))) } }); } catch (error) { next(error); } };
const createSnapshot = async (req, res, next) => { try { const snapshot = await snapshotService.generateSnapshot({ ...scope(req), actorId: req.user?.id || null, force: req.body?.force === true }); res.status(201).json({ success: true, data: { snapshot } }); } catch (error) { next(error); } };
const getSnapshot = async (req, res, next) => { try { const snapshot = await snapshotService.getSnapshot(...Object.values(scope(req)), req.params.snapshotId); if (!snapshot) throw new AppError('Informe post-evento no encontrado', 404, 'NOT_FOUND'); res.json({ success: true, data: { snapshot } }); } catch (error) { next(error); } };

const streamSnapshotArtifact = async (req, res, disposition, next) => {
  try {
    const { organizationId, eventId } = scope(req);
    const snapshot = await snapshotService.getSnapshot(organizationId, eventId, req.params.snapshotId);
    if (!snapshot) throw new AppError('Informe post-evento no encontrado', 404, 'NOT_FOUND');
    const artifact = await artifactService.ensureArtifact({ organizationId, eventId, snapshotId: snapshot.id });
    if (!artifact || artifact.status !== artifactService.ARTIFACT_STATUS.READY) throw new AppError('El archivo del informe todavía no está listo', 503, 'REPORT_ARTIFACT_NOT_READY');
    const loaded = await artifactService.getArtifactStream({ organizationId, eventId, snapshotId: snapshot.id, artifactId: artifact.id });
    if (!loaded) throw new AppError('Archivo del informe no encontrado', 404, 'REPORT_ARTIFACT_NOT_FOUND');
    const safeName = String(snapshot.event.name || 'evento').normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'evento';
    res.setHeader('Content-Type', artifact.contentType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    if (disposition === 'attachment') res.setHeader('Content-Disposition', `attachment; filename="informe-post-evento-${safeName}-v${snapshot.snapshotVersion}.html"`);
    return loaded.stream.pipe(res);
  } catch (error) { return next(error); }
};

const previewSnapshot = (req, res, next) => streamSnapshotArtifact(req, res, 'inline', next);
const downloadSnapshot = (req, res, next) => streamSnapshotArtifact(req, res, 'attachment', next);

module.exports = { listSnapshots, createSnapshot, getSnapshot, previewSnapshot, downloadSnapshot };
