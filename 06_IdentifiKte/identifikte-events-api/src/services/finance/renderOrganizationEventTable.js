const { REPORT_COLORS } = require('./exportFormatting');
const { addBorder } = require('./exportFormatting');
const { safeSpreadsheetText } = require('./exportFormatting');
const { moneyFormat } = require('./exportFormatting');
const renderOrganizationEventTable = ({ monthlyRows, sheet, report, currency }) => {
  const eventsStart = 19 + monthlyRows.length;
  sheet.mergeCells(`A${eventsStart}:I${eventsStart}`);
  sheet.getCell(`A${eventsStart}`).value = 'Rendimiento por evento';
  sheet.getCell(`A${eventsStart}`).font = {
    name: 'Aptos Display',
    size: 15,
    bold: true,
    color: { argb: REPORT_COLORS.navy },
  };
  const eventHeader = sheet.getRow(eventsStart + 1);
  [
    'Evento',
    'Estado',
    'Fecha',
    'Entradas pagadas',
    'Pendientes',
    'Check-ins',
    'Moneda',
    'Recaudación',
    'Promedio por inscripción',
  ].forEach((label, index) => {
    const cell = eventHeader.getCell(index + 1);
    cell.value = label;
    cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: REPORT_COLORS.text } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: REPORT_COLORS.navySoft } };
    addBorder(cell);
  });
  eventHeader.height = 24;
  (report.events || [])
    .flatMap((event) =>
      event.totalsByCurrency?.length
        ? event.totalsByCurrency.map((bucket) => ({ event, bucket }))
        : [
            {
              event,
              bucket: {
                currency: event.currency || currency,
                income: event.income,
                pendingCollection: event.pendingCollection,
                averagePerRegistration: event.averagePerRegistration,
              },
            },
          ]
    )
    .forEach(({ event, bucket }, index) => {
      const row = sheet.getRow(eventsStart + 2 + index);
      const values = [
        safeSpreadsheetText(event.eventName),
        String(event.eventStatus || 'Sin estado'),
        event.eventDate ? new Date(event.eventDate) : '',
        Number(event.ticketsPaid ?? event.ticketsSold ?? 0),
        Number(event.ticketsPending || 0),
        Number(event.checkIns || 0),
        bucket.currency,
        bucket.income ?? 0,
        bucket.averagePerRegistration ?? 0,
      ];
      values.forEach((value, col) => {
        const cell = row.getCell(col + 1);
        cell.value = value;
        cell.font = { name: 'Aptos', size: 10, color: { argb: '173547' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: index % 2 ? REPORT_COLORS.surfaceAlt : REPORT_COLORS.surface },
        };
        cell.alignment = { vertical: 'middle', horizontal: col >= 3 ? 'right' : 'left' };
        if (col === 2 && value) cell.numFmt = 'dd mmm yyyy';
        if ([7, 8].includes(col)) cell.numFmt = moneyFormat(bucket.currency || currency);
        if ([3, 4, 5].includes(col)) cell.numFmt = '#,##0';
        addBorder(cell);
      });
    });
  sheet.autoFilter = { from: { row: eventsStart + 1, column: 1 }, to: { row: eventsStart + 1, column: 9 } };
  sheet.pageMargins = { left: 0.25, right: 0.25, top: 0.35, bottom: 0.35, header: 0.15, footer: 0.15 };
  sheet.headerFooter.oddFooter = '&LIdentifiKte · Datos reales de la organización&RPágina &P de &N';
};
module.exports = { renderOrganizationEventTable };
