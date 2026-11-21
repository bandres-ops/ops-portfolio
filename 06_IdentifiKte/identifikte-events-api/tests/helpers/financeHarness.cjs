const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const root = path.resolve(__dirname, '../../src');
const fixed = '2026-11-21T12:00:00.000Z';
class FixedDate extends Date {
  constructor(...args) {
    super(...(args.length ? args : [fixed]));
  }
}
const row = (currency = 'ARS', amount = '100.01') => ({
  currency,
  total_income: amount,
  pending_collection: '20.02',
  average_per_registration: '50.005',
  tickets_sold: '2',
  tickets_paid: '2',
  tickets_pending: '1',
  tickets_refunded: '1',
  check_ins: '1',
  income: amount,
  net_movement: '-25.25',
  refunded_amount: '25.25',
  opening_balance: '10.10',
  ledger_entry_count: '3',
  event_id: 'event-1',
  event_name: 'Evento',
  event_slug: 'evento',
  event_status: 'finished',
  event_date: '2026-11-01',
  ticket_category: 'General',
  average_price: '50.005',
  month_start: '2026-11-01',
  day_start: '2026-11-21',
});
const runFinanceScenario = async (scenario, { legacySource, legacyExportSource } = {}) => {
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
  let queryIndex = 0;
  const db = {
    query: async (sql, values) => {
      trace.push(['sql', sql.replace(/\s+/g, ' ').trim(), values]);
      if (scenario.startsWith('platform')) return platformResults[queryIndex++];
      return { rows: [{ name: 'Organización', currency: 'ARS', fee_percent: '8' }] };
    },
  };
  const stubs = {
    database: db,
    FinanceRepository: financeRepository,
    registrationCore: {
      getConsumedOptions: async (_db, eventId) => {
        trace.push(['consumed', eventId]);
        return { meal: { count: 2 } };
      },
    },
    registrationFormSchema: {
      normalizeRegistrationFormSchema: (x) => x || { fields: [] },
      calculateRegistrationTotal: () => 0,
    },
    planResolutionService: {
      resolveEventBillingContext: async (eventId) => {
        trace.push(['billing', eventId]);
        return { feePercent: 8 };
      },
    },
    saasMrrService: {
      getSaasMrrBreakdown: async () => ({
        byPlan: [],
        current: null,
        currentByCurrency: [],
        mixedCurrencies: false,
      }),
    },
    exportJobQueue: {
      getExportJobStatus: async (_db, jobId) =>
        scenario === 'missing_job'
          ? null
          : { id: jobId, organization_id: 'org-1', status: 'completed', file_url: 'file' },
    },
    errorHandler: {
      AppError: class extends Error {
        constructor(message, statusCode, code) {
          super(message);
          this.statusCode = statusCode;
          this.code = code;
        }
      },
    },
  };
  const cache = new Map();
  function load(filename, text) {
    if (cache.has(filename)) return cache.get(filename).exports;
    const module = { exports: {} };
    cache.set(filename, module);
    const localRequire = (request) => {
      const name = path.basename(request).replace(/\.js$/, '');
      if (Object.hasOwn(stubs, name)) return stubs[name];
      if (!request.startsWith('.')) return require(request);
      const resolved = path.resolve(
        path.dirname(filename),
        request.endsWith('.js') ? request : request + '.js'
      );
      return load(resolved, name === 'FinanceExportService' ? legacyExportSource : undefined);
    };
    vm.runInNewContext(
      '(function(require,module,exports,__dirname){' + (text || fs.readFileSync(filename, 'utf8')) + '\n})',
      { Date: FixedDate, Buffer, console, Map, Set },
      { filename }
    )(localRequire, module, module.exports, path.dirname(filename));
    return module.exports;
  }
  const controller = load(path.join(root, 'controllers/financeController.js'), legacySource);
  const req = {
    params: { eventId: 'event-1', jobId: 'job-1' },
    query: { period: 3, organizationId: 'org-1', search: 'Org', billingStatus: 'current' },
    user: { organizationId: scenario === 'forbidden_job' ? 'other-org' : 'org-1', role: 'owner' },
  };
  let response, error;
  const chunks = [];
  const headers = {};
  const res = Object.assign(
    new (require('node:stream').Writable)({
      write(chunk, _encoding, done) {
        chunks.push(Buffer.from(chunk));
        done();
      },
    }),
    {
      setHeader(name, value) {
        headers[name] = value;
      },
      send(value) {
        response = value;
      },
      json: (value) => {
        response = value;
      },
      status() {
        return this;
      },
    }
  );
  const next = (e) => {
    error = { message: e.message, code: e.code, statusCode: e.statusCode };
  };
  const method = scenario.startsWith('platform')
    ? 'getSuperadminPlatformDashboard'
    : scenario.includes('job')
    ? 'getFinanceExportStatus'
    : scenario.startsWith('owner')
    ? 'getOwnerFinanceDashboard'
    : scenario.startsWith('event')
    ? 'getEventFinanceDashboard'
    : 'getSuperadminFinanceDashboard';
  const exportMethod = scenario.startsWith('platform')
    ? 'exportSuperadminPlatformDashboard'
    : scenario.startsWith('owner')
    ? 'exportOwnerFinanceDashboard'
    : 'exportSuperadminFinanceDashboard';
  await controller[scenario.includes('export') ? exportMethod : method](req, res, next);
  if (scenario.includes('export') && !error) {
    const body = response || Buffer.concat(chunks);
    if (headers['Content-Type']?.includes('spreadsheetml')) {
      const workbook = new (require('exceljs').Workbook)();
      await workbook.xlsx.load(body);
      response = workbook.worksheets.map((sheet) => ({ name: sheet.name, model: sheet.model }));
    } else response = body.toString('utf8');
  }
  return JSON.parse(
    JSON.stringify({ response, error, trace, ...(scenario.includes('export') ? { headers } : {}) })
  );
};
module.exports = { runFinanceScenario };
