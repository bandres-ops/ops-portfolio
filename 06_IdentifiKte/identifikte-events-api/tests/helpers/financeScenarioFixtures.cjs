const buildFinanceScenarioFixtures = ({ scenario, row, structuredClone }) => {
  const trace = [];
  const mixed = scenario.includes('mixed');
  const empty = scenario === 'empty';
  const rows = empty ? [] : mixed ? [row(), row('USD', '12.34')] : [row()];
  const projected = [
    {
      event_id: 'event-1',
      currency: 'ARS',
      price: '10.005',
      capacity: 3,
      registration_form_schema: {
        fields: [{ key: 'meal', type: 'checkbox', label: 'Comida', price: 0.335, limit: 3 }],
      },
    },
  ];
  const metrics = {
    getSummaryMetrics: rows,
    getMonthlyMetrics: rows,
    getDailyMetrics: rows,
    getAddonTimelineRecords: empty
      ? []
      : [
          {
            event_id: 'event-1',
            currency: 'ARS',
            occurred_at: '2026-11-21',
            addon_amount: '0.335',
            registration_form_schema: { fields: [] },
          },
        ],
    getRecentMovements: empty
      ? []
      : [{ occurred_at: '2026-11-21', entry_type: 'refund', amount: '-25.25', currency: 'ARS' }],
    getEventMetrics: rows,
    getCategoryMetrics: rows,
    getProjectedMetrics: empty ? [] : projected,
  };
  const financeRepository = Object.fromEntries(
    Object.entries(metrics).map(([name, value]) => [
      name,
      async (...args) => {
        trace.push([name, ...args]);
        return structuredClone(value);
      },
    ])
  );
  const platformResults = [
    {
      rows: rows.map((x) => ({
        ...x,
        commissions_collected: '8.005',
        commissions_collected_unknown_count: mixed ? '1' : '0',
        commissions_collected_count: '2',
        commissions_pending: null,
        total_volume_paid: x.total_income,
        previous_volume_paid: '0',
        previous_tickets_sold: '0',
      })),
    },
    { rows: [{ active_organizations: '1', active_events: '1', total_events: '1' }] },
    { rows: rows.map((x) => ({ ...x, commissions: '8.005', volume: x.total_income })) },
    { rows: [] },
    { rows: [{ overdue_invoices: '1' }] },
    {
      rows: rows.map((x) => ({
        ...x,
        org_id: 'org-1',
        org_name: 'Organización',
        org_status: 'active',
        event_count: '1',
        platform_revenue: '8.005',
        platform_revenue_unknown_count: mixed ? '1' : '0',
        total_volume: x.total_income,
        fee_percent: 8,
        billing_status: 'current',
      })),
    },
    {
      rows: [
        {
          type: 'overdue',
          id: 'invoice-1',
          org_id: 'org-1',
          org_name: 'Organización',
          amount: null,
          currency: null,
          currency_unavailable: true,
        },
      ],
    },
  ];
  return { trace, financeRepository, platformResults };
};
module.exports = { buildFinanceScenarioFixtures };
