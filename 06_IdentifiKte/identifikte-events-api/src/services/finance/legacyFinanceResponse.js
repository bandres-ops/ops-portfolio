const { sanitizeFilenamePart } = require('./exportFormatting');
const { buildOrganizationFinanceWorkbook } = require('./organizationWorkbook');
const { buildFinanceWorkbook } = require('./genericWorkbook');
const { buildFinanceCsv } = require('./financeCsv');
const sendFinanceExport = async (res, { report, format, filenameBase, eventPage, eventLimit, branding }) => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeBase = sanitizeFilenamePart(filenameBase);
  const filename = `${safeBase}-${stamp}.${format === 'xlsx' ? 'xlsx' : 'csv'}`;

  if (format === 'xlsx') {
    const workbook = branding
      ? await buildOrganizationFinanceWorkbook(report, branding)
      : (await buildFinanceWorkbook(report, { eventPage, eventLimit })).workbook;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    const buffer = await workbook.xlsx.writeBuffer();
    return res.send(buffer);
  }

  const { eventRows } = await buildFinanceWorkbook(report, { eventPage, eventLimit });
  const csv = await buildFinanceCsv(report, eventRows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.send(csv);
};
module.exports = { sendFinanceExport };
