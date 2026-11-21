const { buildFinanceWorkbook } = require('./genericWorkbook');
const { buildFinanceCsv } = require('./financeCsv');
const buildFinanceExportBuffer = async ({ report, format, eventPage, eventLimit }) => {
  if (format === 'xlsx') {
    const { workbook } = await buildFinanceWorkbook(report, { eventPage, eventLimit });
    return {
      buffer: await workbook.xlsx.writeBuffer(),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }
  const { eventRows } = await buildFinanceWorkbook(report, { eventPage, eventLimit });
  return {
    buffer: Buffer.from(await buildFinanceCsv(report, eventRows), 'utf8'),
    contentType: 'text/csv; charset=utf-8',
  };
};
module.exports = { buildFinanceExportBuffer };
