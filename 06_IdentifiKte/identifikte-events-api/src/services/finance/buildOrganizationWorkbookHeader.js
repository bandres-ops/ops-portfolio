const { REPORT_COLORS } = require('./exportFormatting');
const fs = require('fs');
const buildOrganizationWorkbookHeader = ({ workbook, organizationName, logoPath }) => {
  const sheet = workbook.addWorksheet('Reporte financiero', {
    views: [{ showGridLines: false, state: 'frozen', ySplit: 14 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  sheet.properties.defaultRowHeight = 20;
  sheet.columns = [
    { width: 32 },
    { width: 15 },
    { width: 30 },
    { width: 30 },
    { width: 30 },
    { width: 30 },
    { width: 30 },
    { width: 30 },
    { width: 35 },
  ];

  for (let row = 1; row <= 6; row += 1) {
    for (let column = 1; column <= 8; column += 1) {
      sheet.getCell(row, column).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: REPORT_COLORS.navy },
      };
    }
  }
  sheet.mergeCells('A1:F2');
  sheet.mergeCells('A3:I3');
  sheet.mergeCells('A4:I4');
  sheet.getCell('A1').value = 'Reporte financiero';
  sheet.getCell('A1').font = {
    name: 'Aptos Display',
    size: 25,
    bold: true,
    color: { argb: REPORT_COLORS.text },
  };
  sheet.getCell('A1').alignment = { vertical: 'bottom' };
  sheet.getCell('A3').value = organizationName;
  sheet.getCell('A3').font = { name: 'Aptos', size: 13, bold: true, color: { argb: REPORT_COLORS.teal } };
  sheet.getCell('A4').value = `Datos reales de la organización · Generado el ${new Intl.DateTimeFormat(
    'es-AR',
    { dateStyle: 'long', timeStyle: 'short' }
  ).format(new Date())}`;
  sheet.getCell('A4').font = { name: 'Aptos', size: 10, color: { argb: REPORT_COLORS.muted } };
  sheet.getRow(1).height = 28;
  sheet.getRow(2).height = 18;

  if (logoPath && fs.existsSync(logoPath)) {
    const logoId = workbook.addImage({ buffer: fs.readFileSync(logoPath), extension: 'png' });
    sheet.addImage(logoId, { tl: { col: 6.15, row: 0.55 }, ext: { width: 152, height: 38 } });
  }
  return { sheet };
};
module.exports = { buildOrganizationWorkbookHeader };
