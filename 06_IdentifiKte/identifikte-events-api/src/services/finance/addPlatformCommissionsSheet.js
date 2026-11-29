const { styleWorkbookSheet, styleCell, xlsxCurrency } = require('./platformWorkbookFormatting');
const { safeSpreadsheetText } = require('../../utils/spreadsheetText');

const addPlatformCommissionsSheet = ({ workbook, report }) => {
  if (!report.commissions) return;
  const sheet = workbook.addWorksheet('Comisiones todos los medios');
  styleWorkbookSheet(sheet);
  sheet.columns = [{ width: 32 }, { width: 12 }, { width: 22 }, { width: 22 }, { width: 22 }, { width: 25 }];
  sheet.addRow(['Comisiones de ventas pagadas · todos los medios']);
  sheet.addRow(['Cobrar una entrada no confirma el cobro de su comisión por IdentifiKte. Las estimaciones históricas requieren revisión.']);
  sheet.addRow(['Organización', 'Moneda', 'Comisiones del período', 'Cobro confirmado del período', report.commissions.accountReceivable ? 'Saldo acumulado registrado' : 'Por cobrar', 'Ventas con estimación']);
  for (const organization of report.commissions.organizations) {
    const currencies = new Set([...organization.earned.currentByCurrency, ...organization.collected.currentByCurrency,
      ...(organization.accountReceivable?.currentByCurrency || [])].map(item => item.currency));
    for (const currency of currencies) {
      const bucket = organization.earned.currentByCurrency.find(item => item.currency === currency) || { currency, amount: 0, estimatedCount: 0 };
      const collected = organization.collected.currentByCurrency.find((item) => item.currency === bucket.currency);
      const receivable = (organization.accountReceivable || organization.receivable).currentByCurrency.find((item) => item.currency === bucket.currency);
      const row = sheet.addRow([safeSpreadsheetText(organization.orgName), bucket.currency,
        bucket.amount ?? 'A consultar', collected?.amount ?? 'A consultar', receivable?.amount ?? 'A consultar', bucket.estimatedCount]);
      row.eachCell((cell) => styleCell(cell, { alignment: { vertical: 'middle', wrapText: true } }));
      for (const index of [3, 4, 5]) row.getCell(index).numFmt = xlsxCurrency(bucket.currency);
    }
  }
  sheet.views = [{ showGridLines: false, state: 'frozen', ySplit: 3 }];
  if (sheet.rowCount > 3) sheet.autoFilter = { from: 'A3', to: `F${sheet.rowCount}` };
};

module.exports = { addPlatformCommissionsSheet };
