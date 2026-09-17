const db = require('../config/database');
const { paidRegistration, soldTicket, grossTicketValue, buyerTotal } = require('./metricsDefinitions');

// Only aggregates backed by persisted data are exposed. No checkpoint, group,
// or GPS metric is fabricated when there is no corresponding event stream.
const getEventAdvancedAnalytics = async (eventId, client = db) => {
  const result = await client.query(`
    WITH event_scope AS (
      SELECT id, organization_id
      FROM events_base
      WHERE id = $1 AND deleted_at IS NULL
    ),
    sales_by_hour AS (
      SELECT date_trunc('hour', COALESCE(r.paid_at, r.created_at)) AS bucket,
             COUNT(*) FILTER (WHERE ${soldTicket('r')})::int AS sold,
             COALESCE(SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS gross_ticket_value,
             COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS buyer_total
      FROM registrations_base r
      JOIN event_scope e ON e.id = r.event_id
      WHERE r.deleted_at IS NULL
      GROUP BY 1 ORDER BY 1
    ),
    payment_status_by_hour AS (
      SELECT date_trunc('hour', COALESCE(r.paid_at, r.created_at)) AS bucket,
             COUNT(*) FILTER (WHERE r.payment_status = 'paid')::int AS paid,
             COUNT(*) FILTER (WHERE r.payment_status = 'pending')::int AS pending,
             COUNT(*) FILTER (WHERE r.payment_status = 'failed')::int AS failed,
             COUNT(*) FILTER (WHERE r.payment_status = 'refunded')::int AS refunded
      FROM registrations_base r
      JOIN event_scope e ON e.id = r.event_id
      WHERE r.deleted_at IS NULL
      GROUP BY 1 ORDER BY 1
    ),
    checkins_by_hour AS (
      SELECT date_trunc('hour', s.scanned_at) AS bucket, COUNT(*)::int AS check_ins
      FROM scans s JOIN event_scope e ON e.id = s.event_id
      GROUP BY 1 ORDER BY 1
    ),
    scanner_performance AS (
      SELECT s.staff_id, COUNT(*)::int AS check_ins
      FROM scans s JOIN event_scope e ON e.id = s.event_id
      GROUP BY s.staff_id ORDER BY check_ins DESC
    ),
    event_comparison AS (
      SELECT e.id, e.name,
             COUNT(r.id) FILTER (WHERE ${soldTicket('r')})::int AS sold,
             COUNT(r.id) FILTER (WHERE ${paidRegistration('r')})::int AS paid,
             COUNT(r.id) FILTER (WHERE r.checked_in = true)::int AS check_ins,
             COALESCE(SUM(${grossTicketValue('r')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS gross_ticket_value
      FROM events_base e
      LEFT JOIN registrations_base r ON r.event_id = e.id AND r.deleted_at IS NULL
      WHERE e.organization_id = (SELECT organization_id FROM event_scope)
        AND e.deleted_at IS NULL
        AND e.id <> $1
      GROUP BY e.id, e.name
      ORDER BY e.id DESC
      LIMIT 20
    )
    SELECT
      COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'bucket', bucket, 'sold', sold,
        'gross_ticket_value', gross_ticket_value, 'buyer_total', buyer_total
      )) FROM sales_by_hour), '[]'::jsonb) AS sales_by_hour,
      COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'bucket', bucket, 'paid', paid, 'pending', pending,
        'failed', failed, 'refunded', refunded
      )) FROM payment_status_by_hour), '[]'::jsonb) AS payment_status_by_hour,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('bucket', bucket, 'check_ins', check_ins)) FROM checkins_by_hour), '[]'::jsonb) AS entry_throughput,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('staff_id', staff_id, 'check_ins', check_ins)) FROM scanner_performance), '[]'::jsonb) AS scanner_performance,
      COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'event_id', id, 'name', name, 'sold', sold, 'paid', paid,
        'check_ins', check_ins, 'gross_ticket_value', gross_ticket_value
      )) FROM event_comparison), '[]'::jsonb) AS event_comparison
  `, [eventId]);

  const row = result.rows[0] || {};
  return {
    sales_by_hour: Array.isArray(row.sales_by_hour) ? row.sales_by_hour : [],
    payment_status_by_hour: Array.isArray(row.payment_status_by_hour) ? row.payment_status_by_hour : [],
    entry_throughput: Array.isArray(row.entry_throughput) ? row.entry_throughput : [],
    scanner_performance: Array.isArray(row.scanner_performance) ? row.scanner_performance : [],
    event_comparison: Array.isArray(row.event_comparison) ? row.event_comparison : [],
    capabilities: {
      historical: true,
      eventComparison: true,
      salesByHour: true,
      paymentStatusByHour: true,
      entryThroughput: true,
      scannerPerformance: true,
      checkInTimes: true,
      checkpoints: false,
      groups: false,
      gpsOperational: false,
    },
  };
};

module.exports = { getEventAdvancedAnalytics };
