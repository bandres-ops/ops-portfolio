const BaseRepository = require('./BaseRepository');
const {
  paidRegistration,
  soldTicket,
  providerSale,
  manualSale,
  bankTransferSale,
  complimentaryRegistration,
  registrationSource,
  reportableRegistrationValue,
  buyerTotal,
} = require('../services/metricsDefinitions');

class FinanceRepository extends BaseRepository {
  buildScopeClause(eventId, organizationId, alias = 'e') {
    if (eventId) {
      return { clause: `WHERE ${alias}.id = $1`, params: [eventId] };
    }
    if (organizationId) {
      return { clause: `WHERE ${alias}.organization_id = $1`, params: [organizationId] };
    }
    return { clause: '', params: [] };
  }

  getMonthlyWhereClause(eventId, organizationId) {
    if (eventId) {
      return "WHERE e.id = $1 AND r.deleted_at IS NULL AND r.payment_status IN ('paid', 'manual_approved', 'pending')";
    }
    if (organizationId) {
      return "WHERE e.organization_id = $1 AND r.deleted_at IS NULL AND r.payment_status IN ('paid', 'manual_approved', 'pending')";
    }
    return "WHERE r.deleted_at IS NULL AND r.payment_status IN ('paid', 'manual_approved', 'pending')";
  }

  getLedgerMonthlyWhereClause(eventId, organizationId) {
    if (eventId) {
      return 'WHERE l.event_id = $1';
    }
    if (organizationId) {
      return 'WHERE e.organization_id = $1';
    }
    return '';
  }

  async getSummaryMetrics(eventId, organizationId, client = null) {
    const summaryScope = this.buildScopeClause(eventId, organizationId, 'e');
    const registrationScope = summaryScope.clause
      ? `${summaryScope.clause} AND r.deleted_at IS NULL`
      : 'WHERE r.deleted_at IS NULL';
    const result = await this.query(
      `
        SELECT
          COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          COALESCE(SUM(${reportableRegistrationValue('r', 'e')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS total_income,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE r.payment_status = 'pending'), 0) AS pending_collection,
          COUNT(*) FILTER (WHERE ${soldTicket('r')}) AS tickets_sold,
          COUNT(*) FILTER (WHERE ${paidRegistration('r')}) AS tickets_paid,
          COUNT(*) FILTER (WHERE ${providerSale('r', 'e')}) AS provider_tickets_sold,
          COUNT(*) FILTER (WHERE ${manualSale('r', 'e')}) AS manual_tickets_sold,
          COUNT(*) FILTER (WHERE ${bankTransferSale('r', 'e')}) AS bank_transfer_tickets_sold,
          COUNT(*) FILTER (WHERE ${complimentaryRegistration('r', 'e')}) AS complimentary_tickets,
          COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0) AS tickets_pending,
          COUNT(*) FILTER (WHERE r.payment_status IN ('refunded', 'cancelled', 'canceled', 'charged_back', 'chargeback')) AS tickets_refunded,
          COUNT(*) FILTER (WHERE r.checked_in = TRUE) AS check_ins,
          COALESCE(AVG(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')} AND r.ticket_price IS NOT NULL), 0) AS average_per_registration
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        INNER JOIN organizations o ON o.id = e.organization_id
        ${registrationScope}
        GROUP BY 1
        ORDER BY 1
      `,
      summaryScope.params,
      client
    );
    return result.rows;
  }

  async getMonthlyMetrics(eventId, organizationId, client = null) {
    const scopeParams = this.buildScopeClause(eventId, organizationId, 'r').params;
    const monthlyWhere = this.getMonthlyWhereClause(eventId, organizationId);
    const ledgerMonthlyWhere = this.getLedgerMonthlyWhereClause(eventId, organizationId);
    
    const result = await this.query(
      `
        WITH months AS (
          SELECT generate_series(
            date_trunc('month', NOW()) - INTERVAL '11 months',
            date_trunc('month', NOW()),
            INTERVAL '1 month'
          ) AS month_start
        ),
        monthly_data AS (
          SELECT
            date_trunc('month', COALESCE(r.paid_at, r.created_at)) AS month_start,
            COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
            COALESCE(SUM(${reportableRegistrationValue('r', 'e')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS income,
            COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE r.payment_status = 'pending'), 0) AS pending_collection,
            COUNT(*) FILTER (WHERE ${soldTicket('r')}) AS tickets_sold,
          COUNT(*) FILTER (WHERE ${providerSale('r', 'e')}) AS provider_tickets_sold,
          COUNT(*) FILTER (WHERE ${manualSale('r', 'e')}) AS manual_tickets_sold,
          COUNT(*) FILTER (WHERE ${complimentaryRegistration('r', 'e')}) AS complimentary_tickets,
            COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0) AS tickets_pending
          FROM registrations r
          INNER JOIN events e ON e.id = r.event_id
          INNER JOIN organizations o ON o.id = e.organization_id
          ${monthlyWhere}
          GROUP BY 1, 2
        ),
        legacy_paid_movements AS (
          SELECT
            date_trunc('month', COALESCE(r.paid_at, r.created_at)) AS month_start,
            COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
            COALESCE(SUM(${reportableRegistrationValue('r', 'e')}), 0) AS net_movement,
            COUNT(*) AS entry_count
          FROM registrations r
          INNER JOIN events e ON e.id = r.event_id
          INNER JOIN organizations o ON o.id = e.organization_id
          WHERE ${eventId ? 'e.id = $1' : organizationId ? 'e.organization_id = $1' : 'TRUE'}
            AND r.deleted_at IS NULL
            AND r.payment_status IN ('paid', 'manual_approved', 'refunded', 'chargeback', 'cancelled', 'canceled')
            AND NOT EXISTS (
              SELECT 1
              FROM financial_ledger_entries existing_ledger
              WHERE existing_ledger.registration_id = r.id
                AND existing_ledger.entry_type IN ('payment_approved', 'manual_payment_approval')
            )
          GROUP BY 1, 2
        ),
        ledger_movements AS (
          SELECT
            date_trunc('month', l.occurred_at) AS month_start,
            l.currency,
            COALESCE(SUM(COALESCE(l.base_amount, l.amount, 0)) FILTER (
              WHERE l.entry_type IN ('payment_approved', 'manual_payment_approval', 'refund', 'chargeback', 'cancellation')
            ), 0) AS net_movement,
            COALESCE(SUM(ABS(COALESCE(l.base_amount, l.amount, 0))) FILTER (
              WHERE l.entry_type IN ('refund', 'chargeback', 'cancellation')
            ), 0) AS refunded_amount,
            COUNT(*) FILTER (
              WHERE l.entry_type IN ('payment_approved', 'manual_payment_approval', 'refund', 'chargeback', 'cancellation')
            ) AS entry_count
          FROM financial_ledger_entries l
          INNER JOIN events e ON e.id = l.event_id
          ${ledgerMonthlyWhere}
          GROUP BY 1, 2
        ),
        ledger_opening AS (
          SELECT l.currency, COALESCE(SUM(COALESCE(l.base_amount, l.amount, 0)) FILTER (
            WHERE l.entry_type IN ('payment_approved', 'manual_payment_approval', 'refund', 'chargeback', 'cancellation')
              AND l.occurred_at < (SELECT MIN(month_start) FROM months)
          ), 0) AS opening_balance
          FROM financial_ledger_entries l
          INNER JOIN events e ON e.id = l.event_id
          ${ledgerMonthlyWhere}
          GROUP BY l.currency
        )
        SELECT
          m.month_start,
          k.currency,
          COALESCE(d.income, 0) AS income,
          COALESCE(d.pending_collection, 0) AS pending_collection,
          COALESCE(d.tickets_sold, 0) AS tickets_sold,
          COALESCE(d.tickets_pending, 0) AS tickets_pending,
          COALESCE(l.net_movement, 0) + COALESCE(legacy.net_movement, 0) AS net_movement,
          COALESCE(l.refunded_amount, 0) AS refunded_amount,
          COALESCE(l.entry_count, 0) + COALESCE(legacy.entry_count, 0) AS ledger_entry_count,
          COALESCE(o.opening_balance, 0) + COALESCE((
            SELECT SUM(legacy_opening.net_movement)
            FROM legacy_paid_movements legacy_opening
            WHERE legacy_opening.month_start < (SELECT MIN(month_start) FROM months)
              AND legacy_opening.currency = k.currency
          ), 0) AS opening_balance
        FROM months m
        CROSS JOIN (SELECT currency FROM monthly_data UNION SELECT currency FROM ledger_movements UNION SELECT currency FROM legacy_paid_movements UNION SELECT currency FROM ledger_opening) k
        LEFT JOIN monthly_data d ON d.month_start = m.month_start AND d.currency = k.currency
        LEFT JOIN ledger_movements l ON l.month_start = m.month_start AND l.currency = k.currency
        LEFT JOIN legacy_paid_movements legacy ON legacy.month_start = m.month_start AND legacy.currency = k.currency
        LEFT JOIN ledger_opening o ON o.currency = k.currency
        ORDER BY m.month_start, k.currency
      `,
      scopeParams,
      client
    );
    return result.rows;
  }

  async getDailyMetrics(eventId, organizationId, client = null) {
    const scopeParams = this.buildScopeClause(eventId, organizationId, 'r').params;
    const dailyWhere = this.getMonthlyWhereClause(eventId, organizationId);
    const ledgerWhere = this.getLedgerMonthlyWhereClause(eventId, organizationId);

    const result = await this.query(
      `
        WITH days AS (
          SELECT generate_series(
            date_trunc('day', NOW()) - INTERVAL '364 days',
            date_trunc('day', NOW()),
            INTERVAL '1 day'
          ) AS day_start
        ),
        daily_data AS (
          SELECT
            date_trunc('day', COALESCE(r.paid_at, r.created_at)) AS day_start,
            COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
            COALESCE(SUM(${reportableRegistrationValue('r', 'e')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS income
          FROM registrations r
          INNER JOIN events e ON e.id = r.event_id
          INNER JOIN organizations o ON o.id = e.organization_id
          ${dailyWhere}
          GROUP BY 1, 2
        ),
        legacy_paid_movements AS (
          SELECT
            date_trunc('day', COALESCE(r.paid_at, r.created_at)) AS day_start,
            COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
            COALESCE(SUM(${reportableRegistrationValue('r', 'e')}), 0) AS net_movement,
            COUNT(*) AS entry_count
          FROM registrations r
          INNER JOIN events e ON e.id = r.event_id
          INNER JOIN organizations o ON o.id = e.organization_id
          WHERE ${eventId ? 'e.id = $1' : organizationId ? 'e.organization_id = $1' : 'TRUE'}
            AND r.deleted_at IS NULL
            AND r.payment_status IN ('paid', 'manual_approved', 'refunded', 'chargeback', 'cancelled', 'canceled')
            AND NOT EXISTS (
              SELECT 1
              FROM financial_ledger_entries existing_ledger
              WHERE existing_ledger.registration_id = r.id
                AND existing_ledger.entry_type IN ('payment_approved', 'manual_payment_approval')
            )
          GROUP BY 1, 2
        ),
        ledger_movements AS (
          SELECT
            date_trunc('day', l.occurred_at) AS day_start,
            l.currency,
            COALESCE(SUM(COALESCE(l.base_amount, l.amount, 0)) FILTER (
              WHERE l.entry_type IN ('payment_approved', 'manual_payment_approval', 'refund', 'chargeback', 'cancellation')
            ), 0) AS net_movement,
            COALESCE(SUM(ABS(COALESCE(l.base_amount, l.amount, 0))) FILTER (
              WHERE l.entry_type IN ('refund', 'chargeback', 'cancellation')
            ), 0) AS refunded_amount,
            COUNT(*) FILTER (
              WHERE l.entry_type IN ('payment_approved', 'manual_payment_approval', 'refund', 'chargeback', 'cancellation')
            ) AS entry_count
          FROM financial_ledger_entries l
          INNER JOIN events e ON e.id = l.event_id
          ${ledgerWhere}
          GROUP BY 1, 2
        ),
        ledger_opening AS (
          SELECT l.currency, COALESCE(SUM(COALESCE(l.base_amount, l.amount, 0)) FILTER (
            WHERE l.entry_type IN ('payment_approved', 'manual_payment_approval', 'refund', 'chargeback', 'cancellation')
              AND l.occurred_at < (SELECT MIN(day_start) FROM days)
          ), 0) AS opening_balance
          FROM financial_ledger_entries l
          INNER JOIN events e ON e.id = l.event_id
          ${ledgerWhere}
          GROUP BY l.currency
        )
        SELECT
          d.day_start,
          k.currency,
          COALESCE(dd.income, 0) AS income,
          COALESCE(l.net_movement, 0) + COALESCE(legacy.net_movement, 0) AS net_movement,
          COALESCE(l.refunded_amount, 0) AS refunded_amount,
          COALESCE(l.entry_count, 0) + COALESCE(legacy.entry_count, 0) AS ledger_entry_count,
          COALESCE(o.opening_balance, 0) + COALESCE((
            SELECT SUM(legacy_opening.net_movement)
            FROM legacy_paid_movements legacy_opening
            WHERE legacy_opening.day_start < (SELECT MIN(day_start) FROM days)
              AND legacy_opening.currency = k.currency
          ), 0) AS opening_balance
        FROM days d
        CROSS JOIN (SELECT currency FROM daily_data UNION SELECT currency FROM ledger_movements UNION SELECT currency FROM legacy_paid_movements UNION SELECT currency FROM ledger_opening) k
        LEFT JOIN daily_data dd ON dd.day_start = d.day_start AND dd.currency = k.currency
        LEFT JOIN ledger_movements l ON l.day_start = d.day_start AND l.currency = k.currency
        LEFT JOIN legacy_paid_movements legacy ON legacy.day_start = d.day_start AND legacy.currency = k.currency
        LEFT JOIN ledger_opening o ON o.currency = k.currency
        ORDER BY d.day_start, k.currency
      `,
      scopeParams,
      client
    );
    return result.rows;
  }

  async getAddonTimelineRecords(eventId, organizationId, client = null) {
    const scope = this.buildScopeClause(eventId, organizationId, 'e');
    const whereClause = scope.clause
      ? `${scope.clause} AND r.deleted_at IS NULL AND r.payment_status NOT IN ('failed', 'rejected', 'cancelled', 'refunded', 'charged_back')`
      : "WHERE r.deleted_at IS NULL AND r.payment_status NOT IN ('failed', 'rejected', 'cancelled', 'refunded', 'charged_back')";

    const result = await this.query(
      `
        SELECT
          e.id AS event_id,
          e.registration_form_schema,
          r.additional_data,
          COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          CASE
            WHEN COALESCE(r.additional_data->>'total_amount', '') ~ '^-?[0-9]+(\\.[0-9]+)?$'
              THEN (r.additional_data->>'total_amount')::numeric
            ELSE NULL
          END AS addon_amount,
          COALESCE(r.paid_at, r.created_at) AS occurred_at
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        INNER JOIN organizations o ON o.id = e.organization_id
        ${whereClause}
          AND COALESCE(r.additional_data, '{}'::jsonb) <> '{}'::jsonb
      `,
      scope.params,
      client
    );
    return result.rows;
  }

  async getRecentMovements(eventId, organizationId, client = null) {
    const scope = this.buildScopeClause(eventId, organizationId, 'e');
    const registrationScope = scope.clause ? `${scope.clause} AND r.deleted_at IS NULL AND` : 'WHERE r.deleted_at IS NULL AND';
    const result = await this.query(
      `WITH ledger_movements AS (
         SELECT l.occurred_at, l.entry_type, l.provider,
                CASE
                  WHEN r.id IS NOT NULL THEN ${registrationSource('r', 'e')}
                  ELSE COALESCE(NULLIF(l.provider, ''), 'unknown')
                END AS source,
                COALESCE(l.base_amount, l.amount, 0) AS amount,
                l.currency
         FROM financial_ledger_entries l
         INNER JOIN events e ON e.id = l.event_id
         LEFT JOIN registrations r ON r.id = l.registration_id
         ${scope.clause}
       ),
       historical_registration_movements AS (
         SELECT COALESCE(r.paid_at, r.created_at) AS occurred_at,
                'manual_payment_approval' AS entry_type,
                COALESCE(NULLIF(r.payment_provider, ''), 'manual') AS provider,
                ${registrationSource('r', 'e')} AS source,
                ${reportableRegistrationValue('r', 'e')} AS amount,
                COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency
         FROM registrations r
         INNER JOIN events e ON e.id = r.event_id
         INNER JOIN organizations o ON o.id = e.organization_id
         ${registrationScope} ${paidRegistration('r')}
           AND ${buyerTotal('r')} > 0
           AND NOT EXISTS (
             SELECT 1
             FROM financial_ledger_entries existing_ledger
             WHERE existing_ledger.registration_id = r.id
               AND existing_ledger.entry_type IN ('payment_approved', 'manual_payment_approval')
           )
       )
       SELECT occurred_at, entry_type, provider, source, amount, currency
       FROM (
         SELECT * FROM ledger_movements
         UNION ALL
         SELECT * FROM historical_registration_movements
       ) movements
       ORDER BY occurred_at DESC
       LIMIT 5`,
      scope.params,
      client
    );
    return result.rows;
  }

  async getEventMetrics(eventId, organizationId, client = null) {
    const scope = this.buildScopeClause(eventId, organizationId, 'e');
    const result = await this.query(
      `
        SELECT
          e.id AS event_id,
          e.name AS event_name,
          e.slug AS event_slug,
          e.status AS event_status,
          e.start_date AS event_date,
          COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          COALESCE(SUM(${reportableRegistrationValue('r', 'e')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS income,
          COALESCE(SUM(${buyerTotal('r')}) FILTER (WHERE r.payment_status = 'pending'), 0) AS pending_collection,
          COUNT(*) FILTER (WHERE ${soldTicket('r')}) AS tickets_sold,
          COUNT(*) FILTER (WHERE ${paidRegistration('r')}) AS tickets_paid,
          COUNT(*) FILTER (WHERE ${providerSale('r', 'e')}) AS provider_tickets_sold,
          COUNT(*) FILTER (WHERE ${manualSale('r', 'e')}) AS manual_tickets_sold,
          COUNT(*) FILTER (WHERE ${bankTransferSale('r', 'e')}) AS bank_transfer_tickets_sold,
          COUNT(*) FILTER (WHERE ${complimentaryRegistration('r', 'e')}) AS complimentary_tickets,
          COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0) AS tickets_pending,
          COUNT(*) FILTER (WHERE r.payment_status IN ('refunded', 'cancelled', 'canceled', 'charged_back', 'chargeback')) AS tickets_refunded,
          COUNT(*) FILTER (WHERE r.checked_in = TRUE) AS check_ins,
          COALESCE(AVG(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')} AND r.ticket_price IS NOT NULL), 0) AS average_per_registration
        FROM events e
        LEFT JOIN registrations r ON r.event_id = e.id AND r.deleted_at IS NULL
        INNER JOIN organizations o ON o.id = e.organization_id
        ${scope.clause}
        GROUP BY e.id, e.name, e.slug, e.status, e.start_date, 6
        ORDER BY e.name ASC, 6
      `,
      scope.params,
      client
    );
    return result.rows;
  }

  async getCategoryMetrics(eventId, organizationId, client = null) {
    const scope = this.buildScopeClause(eventId, organizationId, 'e');
    const result = await this.query(
      `
        SELECT
          COALESCE(NULLIF(BTRIM(r.ticket_type), ''), 'Sin categoria') AS ticket_category,
          COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency,
          COALESCE(SUM(${reportableRegistrationValue('r', 'e')}) FILTER (WHERE ${paidRegistration('r')}), 0) AS income,
          COUNT(*) FILTER (WHERE ${soldTicket('r')}) AS tickets_sold,
          COUNT(*) FILTER (WHERE ${paidRegistration('r')}) AS tickets_paid,
          COUNT(*) FILTER (WHERE ${providerSale('r', 'e')}) AS provider_tickets_sold,
          COUNT(*) FILTER (WHERE ${manualSale('r', 'e')}) AS manual_tickets_sold,
          COUNT(*) FILTER (WHERE ${bankTransferSale('r', 'e')}) AS bank_transfer_tickets_sold,
          COUNT(*) FILTER (WHERE ${complimentaryRegistration('r', 'e')}) AS complimentary_tickets,
          COUNT(*) FILTER (WHERE r.payment_status = 'pending' AND ${buyerTotal('r')} > 0) AS tickets_pending,
          COALESCE(AVG(${buyerTotal('r')}) FILTER (WHERE ${paidRegistration('r')} AND r.ticket_price IS NOT NULL), 0) AS average_price
        FROM registrations r
        INNER JOIN events e ON e.id = r.event_id
        INNER JOIN organizations o ON o.id = e.organization_id
        ${scope.clause ? `${scope.clause} AND r.deleted_at IS NULL` : 'WHERE r.deleted_at IS NULL'}
        GROUP BY 1, 2
        ORDER BY ticket_category ASC, 2
      `,
      scope.params,
      client
    );
    return result.rows;
  }

  async getProjectedMetrics(eventId, organizationId, client = null) {
    const scope = this.buildScopeClause(eventId, organizationId, 'e');
    const result = await this.query(
      `
        SELECT
          e.id AS event_id,
          e.registration_form_schema,
          COALESCE((e.settings->>'capacity')::int, 0) AS capacity,
          COALESCE((e.settings->>'price')::numeric, 0) AS price,
          COALESCE(NULLIF(e.settings->>'currency', ''), o.currency, 'ARS') AS currency
        FROM events e
        INNER JOIN organizations o ON o.id = e.organization_id
        ${scope.clause}
      `,
      scope.params,
      client
    );
    return result.rows;
  }
}

module.exports = new FinanceRepository();
