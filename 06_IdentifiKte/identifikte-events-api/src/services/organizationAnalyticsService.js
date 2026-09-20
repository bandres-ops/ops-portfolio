const db = require('../config/database');
const {
  paidRegistration,
  registrationSource,
  soldTicket,
  providerSale,
  manualSale,
  complimentaryRegistration,
  grossTicketValue,
  buyerTotal,
} = require('./metricsDefinitions');

const toNumber = (value) => Number.parseFloat(value || 0);
const toInteger = (value) => Number.parseInt(value, 10) || 0;

const buildEventFilters = (filters = {}, startIndex = 2) => {
  const clauses = [];
  const params = [];
  let index = startIndex;
  if (filters.eventId) { clauses.push(`e.id = $${index++}`); params.push(filters.eventId); }
  if (filters.from) { clauses.push(`e.start_date::date >= $${index++}::date`); params.push(filters.from); }
  if (filters.to) { clauses.push(`e.start_date::date <= $${index++}::date`); params.push(filters.to); }
  return { sql: clauses.length ? ` AND ${clauses.join(' AND ')}` : '', params };
};

const loadOrganizationAnalyticsRows = async (organizationId, client, filters = {}) => {
  const eventFilters = buildEventFilters(filters);
  const trendFilters = buildEventFilters(filters);
  const sourceFilters = buildEventFilters(filters);
  const eventResult = await client.query(`
      SELECT
        e.id AS event_id,
        e.name AS event_name,
        e.status AS event_status,
        e.start_date,
        e.end_date,
        COUNT(r.id) FILTER (WHERE ${paidRegistration('r')}) AS entries_issued,
        COUNT(r.id) FILTER (WHERE ${soldTicket('r')}) AS paid_entries,
        COUNT(r.id) FILTER (WHERE ${providerSale('r', 'e')}) AS provider_entries,
        COUNT(r.id) FILTER (WHERE ${manualSale('r', 'e')}) AS manual_entries,
        COUNT(r.id) FILTER (WHERE ${complimentaryRegistration('r', 'e')}) AS complimentary_entries,
        COUNT(r.id) FILTER (WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0) AS pending_payment,
        COUNT(r.id) FILTER (WHERE ${paidRegistration('r')} AND r.checked_in = TRUE) AS check_ins,
        COALESCE(SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS revenue,
        COALESCE(AVG(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')} AND r.ticket_price IS NOT NULL), 0) AS average_ticket
      FROM events_base e
      LEFT JOIN registrations_base r
        ON r.event_id = e.id
       AND r.organization_id = e.organization_id
       AND r.organization_id = $1
       AND r.deleted_at IS NULL
      WHERE e.organization_id = $1
        AND e.deleted_at IS NULL
        ${eventFilters.sql}
      GROUP BY e.id, e.name, e.status, e.start_date, e.end_date
      ORDER BY revenue DESC, e.name ASC
    `, [organizationId, ...eventFilters.params]);

  const trendResult = await client.query(`
      SELECT
        date_trunc('month', r.checked_in_at) AS month,
        COUNT(r.id) FILTER (WHERE ${paidRegistration('r')}) AS paid_entries,
        COUNT(r.id) FILTER (WHERE ${paidRegistration('r')} AND r.checked_in = TRUE) AS check_ins,
        COALESCE(SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS revenue
      FROM registrations_base r
      INNER JOIN events_base e ON e.id = r.event_id
      WHERE e.organization_id = $1
        AND e.deleted_at IS NULL
        AND r.organization_id = e.organization_id
        AND r.deleted_at IS NULL
        AND ${paidRegistration('r')}
        AND r.checked_in = TRUE
        AND r.checked_in_at IS NOT NULL
        ${trendFilters.sql}
      GROUP BY 1
      ORDER BY 1 ASC
    `, [organizationId, ...trendFilters.params]);

  const sourceResult = await client.query(`
      SELECT
        ${registrationSource('r', 'e')} AS source,
        COUNT(r.id) FILTER (WHERE ${paidRegistration('r')}) AS entries,
        COALESCE(SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS revenue
      FROM registrations_base r
      INNER JOIN events_base e ON e.id = r.event_id
      WHERE e.organization_id = $1
        AND e.deleted_at IS NULL
        AND r.organization_id = e.organization_id
        AND r.deleted_at IS NULL
        ${sourceFilters.sql}
      GROUP BY 1
      ORDER BY entries DESC, source ASC
    `, [organizationId, ...sourceFilters.params]);

  return { eventResult, trendResult, sourceResult };
};

const buildOrganizationAnalytics = (organizationId, { eventResult, trendResult, sourceResult }) => {

  const events = eventResult.rows.map((row) => {
    const entriesIssued = toInteger(row.entries_issued);
    const checkIns = toInteger(row.check_ins);
    return {
      eventId: row.event_id,
      eventName: row.event_name,
      eventStatus: row.event_status,
      eventStartDate: row.start_date,
      eventEndDate: row.end_date,
      entriesIssued,
      paidEntries: toInteger(row.paid_entries),
      providerEntries: toInteger(row.provider_entries),
      manualEntries: toInteger(row.manual_entries),
      complimentaryEntries: toInteger(row.complimentary_entries),
      pendingPayment: toInteger(row.pending_payment),
      checkIns,
      attendanceRate: entriesIssued > 0 ? checkIns / entriesIssued : null,
      revenue: toNumber(row.revenue),
      averageTicket: toNumber(row.average_ticket),
    };
  });

  const summary = events.reduce((result, event) => ({
    eventCount: result.eventCount + 1,
    entriesIssued: result.entriesIssued + event.entriesIssued,
    paidEntries: result.paidEntries + event.paidEntries,
    pendingPayment: result.pendingPayment + event.pendingPayment,
    checkIns: result.checkIns + event.checkIns,
    revenue: result.revenue + event.revenue,
  }), {
    eventCount: 0,
    entriesIssued: 0,
    paidEntries: 0,
    pendingPayment: 0,
    checkIns: 0,
    revenue: 0,
  });

  return {
    organizationId,
    summary: {
      ...summary,
      attendanceRate: summary.entriesIssued > 0 ? summary.checkIns / summary.entriesIssued : null,
      averageTicket: summary.paidEntries > 0 ? summary.revenue / summary.paidEntries : 0,
    },
    events,
    trends: trendResult.rows.map((row) => ({
      month: row.month,
      paidEntries: toInteger(row.paid_entries),
      checkIns: toInteger(row.check_ins),
      revenue: toNumber(row.revenue),
    })),
    sources: sourceResult.rows.map((row) => ({
      source: row.source || 'other',
      entries: toInteger(row.entries),
      revenue: toNumber(row.revenue),
    })),
  };
};

const getOrganizationAdvancedAnalytics = async (organizationId, client, filters = {}) => {
  if (client) {
    return buildOrganizationAnalytics(organizationId, await loadOrganizationAnalyticsRows(organizationId, client, filters));
  }

  // Keep the tenant boundary explicit at the service boundary. The caller has
  // already resolved this organization from authenticated request context;
  // establishing it here prevents analytics queries from depending on an
  // ambient AsyncLocalStorage context and failing before the first SQL query.
  return db.withTenantTransaction(organizationId, async (tenantClient) => (
    buildOrganizationAnalytics(organizationId, await loadOrganizationAnalyticsRows(organizationId, tenantClient, filters))
  ));
};

module.exports = { getOrganizationAdvancedAnalytics };
