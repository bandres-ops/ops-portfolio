const { AppError } = require('../middleware/errorHandler');
const service = require('../services/cardPrintJobService');

const context = (req) => {
  const organizationId = req.user?.organizationId;
  if (!organizationId || !req.user?.id || !req.user?.role) throw new AppError('Contexto de organización requerido.', 403, 'ORGANIZATION_CONTEXT_REQUIRED');
  return { organizationId, actor: { id: req.user.id, role: req.user.role } };
};
const preflight = async (req, res, next) => {
  try { const { organizationId } = context(req); const data = await service.preflight({ organizationId, ...req.body }); res.json({ success: true, data }); }
  catch (error) { next(error); }
};
const create = async (req, res, next) => {
  try { const { organizationId, actor } = context(req); const data = await service.createJob({ organizationId, actor, ...req.body }); res.status(201).json({ success: true, data }); }
  catch (error) { next(error); }
};
const get = async (req, res, next) => {
  try { const { organizationId } = context(req); const data = await service.getJob({ organizationId, jobId: req.params.jobId }); res.json({ success: true, data }); }
  catch (error) { next(error); }
};
const prepare = async (req, res, next) => {
  try { const { organizationId, actor } = context(req); const data = await service.prepare({ organizationId, actor, jobId: req.params.jobId, req }); res.json({ success: true, data }); }
  catch (error) { next(error); }
};
const download = async (req, res, next) => {
  try {
    const { organizationId, actor } = context(req);
    const {pdf,document} = await service.downloadDocument({ organizationId, actor, jobId: req.params.jobId });
    res.set({'X-Card-Print-Document-Id':document.id,'X-Card-Print-Document-Sequence':String(document.sequence),'X-Card-Print-Document-SHA256':document.pdf_sha256});
    res.set({ 'Content-Type': 'application/pdf', 'Content-Length': pdf.byteLength, 'Content-Disposition': `attachment; filename="identifikte-cards-${req.params.jobId}.pdf"`, 'Cache-Control': 'private, no-store, no-cache, max-age=0', Pragma: 'no-cache', Expires: '0', 'X-Content-Type-Options': 'nosniff' });
    return res.status(200).send(pdf);
  } catch (error) { return next(error); }
};
const complete = async (req, res, next) => {
  try { const { organizationId, actor } = context(req); const data = await service.complete({ organizationId, actor, jobId: req.params.jobId }); res.json({ success: true, data }); }
  catch (error) { next(error); }
};
module.exports = { preflight, create, get, prepare, download, complete };
