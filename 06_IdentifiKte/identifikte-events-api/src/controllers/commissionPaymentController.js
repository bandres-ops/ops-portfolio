const account = require('../services/finance/commissionAccountService');
const service = require('../services/finance/commissionPaymentService');
const receipts = require('../services/finance/commissionReceiptService');
const organizationId = (req) => req.user.role === 'superadmin' ? req.body?.organizationId || req.query.organizationId : req.user.organizationId;
const list = async (req, res, next) => {
  try { res.json({ success: true, data: await account.getAccount(organizationId(req), req.query.page) }); } catch (error) { next(error); }
};
const report = async (req, res, next) => {
  try { const data = await service.report({ organizationId: organizationId(req), actor: req.user, input: req.body }); res.status(201).json({ success: true, data }); } catch (error) { next(error); }
};
const decide = (action) => async (req, res, next) => {
  try { const data = await service.transition({ organizationId: organizationId(req), id: req.params.id, actor: req.user,
    action, reason: req.body.reason, allowCredit: req.body.allowCredit }); res.json({ success: true, data }); } catch (error) { next(error); }
};
const attach = async (req, res, next) => {
  // Hold the uploaded object while its database transaction is in flight.
  if (req.file) req.file.storagePersisted = true;
  try {
    const data = await receipts.attach({ organizationId: organizationId(req), id: req.params.id, actor: req.user, file: req.file });
    req.file.storagePersisted = true;
    res.status(201).json({ success: true, data });
  } catch (error) { await receipts.discardUnattached(organizationId(req), req.file); next(error); }
};
const access = async (req, res, next) => {
  try {
    const data = await receipts.access(organizationId(req), req.params.id);
    const url = data.providerUrl || `${req.protocol}://${req.get('host')}/uploads/${data.key}?signature=${encodeURIComponent(data.token)}`;
    res.json({ success: true, data: { url, expiresIn: data.expiresIn, mimeType: data.mimeType } });
  } catch (error) { next(error); }
};
const history = async (req, res, next) => {
  try { res.json({ success: true, data: await account.getHistory(organizationId(req), req.params.id) }); } catch (error) { next(error); }
};
module.exports = { list, report, decide, attach, access, history };
