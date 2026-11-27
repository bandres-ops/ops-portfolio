const { styleWorkbookSheet } = require('./platformWorkbookFormatting');
const { styleCell } = require('./platformWorkbookFormatting');
const { XLSX_COLORS } = require('./platformWorkbookFormatting');
const { billingLabel } = require('./platformWorkbookFormatting');
const { xlsxDate } = require('./platformWorkbookFormatting');
const { xlsxCurrency } = require('./platformWorkbookFormatting');
const addPlatformOrganizationsSheet = ({ workbook, report }) => {
  const organizations = workbook.addWorksheet('Organizaciones');
  styleWorkbookSheet(organizations);
  organizations.columns = [
    { width: 28 },
    { width: 17 },
    { width: 12 },
    { width: 12 },
    { width: 20 },
    { width: 18 },
    { width: 18 },
    { width: 16 },
    { width: 21 },
  ];
  organizations.mergeCells('A1:I2');
  organizations.getCell('A1').value = 'Rendimiento por organización';
  styleCell(organizations.getCell('A1'), {
    fill: XLSX_COLORS.background,
    font: { size: 20, bold: true, color: { argb: XLSX_COLORS.primary } },
  });
  organizations.getCell('A3').value = `Período: últimos ${report.period.months} meses`;
  styleCell(organizations.getCell('A3'), {
    fill: XLSX_COLORS.background,
    font: { color: { argb: XLSX_COLORS.muted } },
  });
  const orgHeaders = [
    'Organización',
    'Plan',
    'Eventos',
    'Moneda',
    'Comisión confirmada',
    'Volumen vendedor',
    'Estado de cobro',
    'Estado',
    'Última actividad',
  ];
  const orgHeader = organizations.addRow(orgHeaders);
  orgHeader.height = 26;
  orgHeader.eachCell((cell) =>
    styleCell(cell, {
      fill: 'FF173447',
      font: { bold: true },
      alignment: { horizontal: 'center', wrapText: true },
    })
  );
  (report.organizations || [])
    .flatMap((organization) => {
      const currencies = new Set([
        ...(organization.totalVolumeByCurrency || []).map((row) => row.currency),
        ...(organization.platformRevenueByCurrency || []).map((row) => row.currency),
      ]);
      return [...currencies].map((currency) => ({
        organization,
        currency,
        volume: organization.totalVolumeByCurrency?.find((row) => row.currency === currency)?.amount ?? 0,
        commission:
          organization.platformRevenueByCurrency?.find((row) => row.currency === currency)?.amount ??
          'A consultar',
      }));
    })
    .forEach(({ organization, currency, volume, commission }, index) => {
      const row = organizations.addRow([
        organization.orgName,
        organization.planName,
        organization.eventCount,
        currency,
        commission,
        volume,
        billingLabel(organization.billingStatus),
        organization.organizationStatus === 'active' ? 'Activa' : organization.organizationStatus,
        xlsxDate(organization.lastActivity),
      ]);
      row.height = 22;
      row.eachCell((cell) => styleCell(cell, { fill: index % 2 ? 'FF0B1A23' : XLSX_COLORS.surface }));
      row.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };
      if (typeof commission === 'number') row.getCell(5).numFmt = xlsxCurrency(currency);
      row.getCell(6).numFmt = xlsxCurrency(currency);
      const billing = row.getCell(7);
      billing.font = {
        name: 'Aptos',
        bold: true,
        color: {
          argb:
            organization.billingStatus === 'current'
              ? XLSX_COLORS.primary
              : organization.billingStatus === 'pending'
              ? XLSX_COLORS.warning
              : XLSX_COLORS.danger,
        },
      };
    });
  if (organizations.rowCount > orgHeader.number)
    organizations.autoFilter = { from: `A${orgHeader.number}`, to: `I${organizations.rowCount}` };
};
module.exports = { addPlatformOrganizationsSheet };
