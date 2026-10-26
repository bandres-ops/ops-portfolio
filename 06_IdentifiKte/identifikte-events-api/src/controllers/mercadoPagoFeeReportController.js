const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { importSettlementCsv } = require('../services/mercadoPagoFeeReportService');

const organizationIdFor = (req) => {
  const id = req.user?.organizationId;
  if (!id) throw new AppError('No se pudo determinar la organización.', 403, 'ORGANIZATION_REQUIRED');
  return id;
};

const importReport = async (req, res, next) => {
  try {
    if (!req.file?.buffer) throw new AppError('Seleccioná un reporte CSV de Mercado Pago.', 400, 'REPORT_REQUIRED');
    if (!/\.csv$/i.test(req.file.originalname || '') || !['text/csv', 'text/plain', 'application/vnd.ms-excel', 'application/octet-stream'].includes(req.file.mimetype)) {
      throw new AppError('El archivo debe ser un CSV de Mercado Pago.', 400, 'INVALID_REPORT_TYPE');
    }
    const result = await db.withTenantTransaction(organizationIdFor(req), (client) => importSettlementCsv({
      client, organizationId: req.user.organizationId, actorId: req.user.id, buffer: req.file.buffer,
    }));
    res.status(result.duplicateFile ? 200 : 201).json({ success: true, data: result });
  } catch (error) {
    if (error.status && !(error instanceof AppError)) next(new AppError(error.message, error.status, 'INVALID_MP_REPORT'));
    else next(error);
  }
};

const listImports = async (req, res, next) => {
  try {
    const result = await db.withTenantTransaction(organizationIdFor(req), (client) => client.query(
      `SELECT id,format,total_rows AS "totalRows",matched_rows AS "matchedRows",pending_rows AS "pendingRows",created_at AS "createdAt"
       FROM mercadopago_fee_report_imports WHERE organization_id=$1 ORDER BY created_at DESC LIMIT 20`, [req.user.organizationId],
    ));
    res.json({ success: true, data: { imports: result.rows } });
  } catch (error) { next(error); }
};

const listMovements = async (req, res, next) => {
  try {
    const organizationId = organizationIdFor(req);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.importId)) {
      throw new AppError('El identificador del reporte no es válido.', 400, 'INVALID_REPORT_ID');
    }
    const result = await db.withTenantTransaction(organizationId, (client) => client.query(
      `SELECT id,provider_payment_id AS "providerPaymentId",transaction_type AS "transactionType",
        transaction_amount AS "transactionAmount",transaction_currency AS "transactionCurrency",
        transaction_date AS "transactionDate",marketplace_fee_amount AS "marketplaceFeeAmount",
        match_status AS "matchStatus",match_reason AS "matchReason"
       FROM mercadopago_fee_report_movements
       WHERE organization_id=$1 AND import_id=$2 ORDER BY transaction_date DESC LIMIT 500`,
      [organizationId, req.params.importId],
    ));
    res.json({ success: true, data: { movements: result.rows } });
  } catch (error) { next(error); }
};

module.exports = { importReport, listImports, listMovements };
