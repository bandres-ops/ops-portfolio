const { toAdminEventSettings } = require('../../../dtos/eventSettingsDto');
const buildEventListPayload = ({ result, context, summaryResult, page, limit, total }) => {
  const payload = {
    success: true,
    data: {
      events: result.rows.map((e) => ({
        id: e.id,
        name: e.name,
        slug: e.slug,
        status: e.status,
        dates: { startDate: e.start_date, endDate: e.end_date },
        location: e.location,
        settings: toAdminEventSettings(e.settings, {
          canManagePayments: ['owner', 'superadmin', 'saas_owner'].includes(context.user?.role),
          ticketSoldCounts: e.ticket_type_sales || {},
        }),
        registrationFormSchema: e.registration_form_schema,
        registrationMode: e.registration_mode || 'custom',
        admin: { id: e.admin_id, name: e.admin_name, email: e.admin_email },
        organization: {
          id: e.organization_id,
          name: e.organization_name,
          currency: e.organization_currency || 'ARS',
          plan: e.plan_id ? { id: e.plan_id, name: e.plan_name } : null,
        },
        stats: {
          totalRegistrations: parseInt(e.total_registrations),
          totalPaid: parseInt(e.total_paid),
          totalCheckIn: parseInt(e.total_checkin),
          revenue: e.revenue == null ? null : parseFloat(e.revenue),
          currency:
            Array.isArray(e.revenue_by_currency) && e.revenue_by_currency.length === 1
              ? e.revenue_by_currency[0].currency
              : null,
          mixedCurrencies: Boolean(e.mixed_currencies),
          revenueByCurrency: e.revenue_by_currency || [],
          openIncidents: parseInt(e.open_incidents, 10),
        },
        activity: e.last_activity_at ? { action: e.last_activity_action, at: e.last_activity_at } : null,
        createdAt: e.created_at,
      })),
      metrics: {
        activeEvents: Number(summaryResult.rows[0]?.active_events || 0),
        upcoming30Days: Number(summaryResult.rows[0]?.upcoming_30_days || 0),
        totalRegistrations: Number(summaryResult.rows[0]?.total_registrations || 0),
        confirmedRevenue:
          summaryResult.rows[0]?.confirmed_revenue == null
            ? null
            : Number(summaryResult.rows[0].confirmed_revenue),
        confirmedRevenueCurrency:
          summaryResult.rows[0]?.confirmed_revenue_by_currency?.length === 1
            ? summaryResult.rows[0].confirmed_revenue_by_currency[0].currency
            : null,
        confirmedRevenueMixedCurrencies: Boolean(summaryResult.rows[0]?.mixed_currencies),
        confirmedRevenueByCurrency: summaryResult.rows[0]?.confirmed_revenue_by_currency || [],
      },
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  };
  return { payload };
};
module.exports = { buildEventListPayload };
