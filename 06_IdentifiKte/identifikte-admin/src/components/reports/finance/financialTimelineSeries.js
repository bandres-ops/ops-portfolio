import { formatMonthLabel } from '../../../utils/financialReportFormatting.js';
export function buildFinancialTimelineSeries({ sourceItems, period, isDaily, addonsTotal }) {
  const hasLedgerMovements = sourceItems.some((item) => Number(item.ledgerEntryCount || 0) > 0);
  let runningBalance = Number(sourceItems[0]?.openingBalance || 0);
  let runningAddons = 0;
  const cumulativeItems = sourceItems.map((item) => {
    const movement = hasLedgerMovements ? Number(item.netMovement || 0) : Number(item.income || 0);
    runningBalance += movement;
    runningAddons += Number(item.addonsIncome || 0);
    return { ...item, runningBalance, runningAddons };
  });

  let filteredItems = cumulativeItems;
  if (period !== 'all') {
    const periodCount = Number(period);
    filteredItems = cumulativeItems.slice(-(isDaily ? periodCount * 31 : periodCount));
  }

  const data = filteredItems.map((item) => {
    const movement = hasLedgerMovements ? Number(item.netMovement || 0) : Number(item.income || 0);
    const dateValue = isDaily ? item.day : item.month;
    const d = new Date(dateValue);
    let name = item.label || formatMonthLabel(dateValue);
    if (!Number.isNaN(d.getTime())) {
      name = new Intl.DateTimeFormat(
        'es-AR',
        isDaily ? { day: '2-digit', month: 'short' } : { month: 'short', year: '2-digit' }
      )
        .format(d)
        .replace('.', '');
      name = name.charAt(0).toUpperCase() + name.slice(1);
    }
    return {
      name,
      'Saldo neto': Number(item.runningBalance || 0),
      Movimiento: movement,
      Reembolsado: Number(item.refundedAmount || 0),
      Adicionales: Number(item.runningAddons || 0),
    };
  });

  const allZero = data.every((d) => d['Saldo neto'] === 0 && d.Movimiento === 0);
  const hasAddons = Number(addonsTotal || 0) > 0 || data.some((item) => item.Adicionales > 0);
  return { data, allZero, hasAddons };
}
