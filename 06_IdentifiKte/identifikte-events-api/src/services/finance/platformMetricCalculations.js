const { toNumber } = require('./financePrimitives');
const preparePlatformMetrics = ({ financeRows }) => {
  const ticketsSold = financeRows.reduce((sum, row) => sum + (parseInt(row.tickets_sold, 10) || 0), 0);
  const ticketsPending = financeRows.reduce((sum, row) => sum + (parseInt(row.tickets_pending, 10) || 0), 0);
  const previousTicketsSold = financeRows.reduce(
    (sum, row) => sum + (parseInt(row.previous_tickets_sold, 10) || 0),
    0
  );
  const previousTicketsPending = financeRows.reduce(
    (sum, row) => sum + (parseInt(row.previous_tickets_pending, 10) || 0),
    0
  );
  const platformMoneyMetric = (currentField, previousField, source) => {
    const currentByCurrency = financeRows.map((row) => ({
      currency: String(row.currency || 'ARS').toUpperCase(),
      amount: toNumber(row[currentField]),
      ...(currentField === 'commissions_collected'
        ? {
            confirmedCount: parseInt(row.commissions_collected_count, 10) || 0,
            unknownCount: parseInt(row.commissions_collected_unknown_count, 10) || 0,
          }
        : {}),
    }));
    const previousByCurrency = financeRows.map((row) => ({
      currency: String(row.currency || 'ARS').toUpperCase(),
      amount: toNumber(row[previousField]),
    }));
    const mixedCurrencies = currentByCurrency.length > 1;
    return {
      current: mixedCurrencies ? null : currentByCurrency[0]?.amount || 0,
      previous: mixedCurrencies ? null : previousByCurrency[0]?.amount || 0,
      currency: currentByCurrency.length === 1 ? currentByCurrency[0].currency : null,
      mixedCurrencies,
      currentByCurrency,
      previousByCurrency,
      source,
    };
  };
  return { ticketsSold, ticketsPending, previousTicketsSold, previousTicketsPending, platformMoneyMetric };
};
const buildPlatformMetrics = ({ saasMrr, platformMoneyMetric, financeRows }) => {
  return {
    mrr: saasMrr,
    commissionsCollected: {
      ...platformMoneyMetric(
        'commissions_collected',
        'previous_commissions_collected',
        'Comisiones de marketplace conciliadas con Mercado Pago, menos reversiones registradas.'
      ),
      confirmedCount: financeRows.reduce(
        (sum, row) => sum + (parseInt(row.commissions_collected_count, 10) || 0),
        0
      ),
      unknownCount: financeRows.reduce(
        (sum, row) => sum + (parseInt(row.commissions_collected_unknown_count, 10) || 0),
        0
      ),
    },
    commissionsReceivable: platformMoneyMetric(
      'commissions_pending',
      'previous_commissions_pending',
      'Estimación registrada para pagos pendientes; no confirma una deuda ni un ingreso.'
    ),
    processedVolume: platformMoneyMetric(
      'total_volume_paid',
      'previous_volume_paid',
      'Volumen bruto de pagos de entradas de los vendedores; no es ingreso de IdentifiKte.'
    ),
  };
};
module.exports = { preparePlatformMetrics, buildPlatformMetrics };
