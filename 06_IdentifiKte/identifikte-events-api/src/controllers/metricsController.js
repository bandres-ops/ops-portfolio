const db = require('../config/database');
const { getMetricsJSON } = require('../observability/metrics');
const { tenantStore } = require('../middleware/tenantContext');
const { AppError } = require('../middleware/errorHandler');
const { safeSpreadsheetText } = require('../utils/spreadsheetText');
const { paidRegistration, grossTicketValue } = require('../services/metricsDefinitions');

const getSuperAdminDashboard = async (req, res, next) => {
  try {
    // DB Analytics
    const [users, events, revenue, emails, orgs] = await Promise.all([
      db.query('SELECT COUNT(*) as total FROM users'),
      db.query('SELECT COUNT(*) as total FROM events'),
      db.query(`SELECT COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency, SUM(${grossTicketValue()}) AS total FROM registrations r WHERE ${paidRegistration()} GROUP BY 1 ORDER BY 1`),
      db.query('SELECT COUNT(*) as total FROM email_logs'),
      db.query("SELECT COUNT(*) as total FROM organizations WHERE deleted_at IS NULL AND name != 'Default Organization'"),
    ]);

    const revenueByCurrency = revenue.rows.map((row) => ({ currency: row.currency, amount: parseFloat(row.total || 0) }));
    const stats = {
      users: parseInt(users.rows[0].total, 10),
      events: parseInt(events.rows[0].total, 10),
      revenue: revenueByCurrency.length > 1 ? null : (revenueByCurrency[0]?.amount || 0),
      revenueCurrency: revenueByCurrency.length === 1 ? revenueByCurrency[0].currency : null,
      mixedCurrencies: revenueByCurrency.length > 1,
      revenueByCurrency,
      emailsSent: parseInt(emails.rows[0].total, 10),
      organizations: parseInt(orgs.rows[0].total, 10),
    };

    // Performance Metrics from Memory
    const performance = getMetricsJSON();

    res.json({
      success: true,
      data: {
        stats,
        performance
      }
    });
  } catch (error) {
    next(error);
  }
};

const getOrganizationDashboard = async (req, res, next) => {
  try {
    const context = tenantStore.getStore();
    const organizationId = context?.organizationId;

    if (!organizationId) {
      throw new AppError('No organization context found', 400);
    }

    // DB Analytics (Filtered by Organization implicitly via RLS if enabled, or explicitly here)
    const [users, events, revenue, emails] = await Promise.all([
      db.query(`
        SELECT COUNT(DISTINCT user_id) as total 
        FROM organization_members 
        WHERE organization_id = $1
      `, [organizationId]),
      db.query('SELECT COUNT(*) as total FROM events WHERE organization_id = $1', [organizationId]),
      db.query(`SELECT COALESCE(NULLIF(r.currency, ''), 'ARS') AS currency, SUM(${grossTicketValue()}) AS total FROM registrations r WHERE ${paidRegistration()} AND event_id IN (SELECT id FROM events WHERE organization_id = $1) GROUP BY 1 ORDER BY 1`, [organizationId]),
      db.query('SELECT COUNT(*) as total FROM email_logs WHERE organization_id = $1', [organizationId]),
    ]);

    const eventsCount = parseInt(events.rows[0].total, 10);
    
    // Storage Estimation: 2MB per event on average (banners, logos)
    const estimatedStorageMb = eventsCount * 2;

    const revenueByCurrency = revenue.rows.map((row) => ({ currency: row.currency, amount: parseFloat(row.total || 0) }));
    const stats = {
      users: parseInt(users.rows[0].total, 10),
      events: eventsCount,
      revenue: revenueByCurrency.length > 1 ? null : (revenueByCurrency[0]?.amount || 0),
      revenueCurrency: revenueByCurrency.length === 1 ? revenueByCurrency[0].currency : null,
      mixedCurrencies: revenueByCurrency.length > 1,
      revenueByCurrency,
      emailsSent: parseInt(emails.rows[0].total, 10),
      storageUsedMb: estimatedStorageMb,
    };

    res.json({
      success: true,
      data: {
        stats
      }
    });
  } catch (error) {
    next(error);
  }
};

const getOrganizationLogs = async (req, res, next) => {
  try {
    const context = tenantStore.getStore();
    const organizationId = context?.organizationId;

    const [auditLogs, emailLogs] = await Promise.all([
      db.query('SELECT action, entity, user_id, timestamp AS created_at FROM audit_logs WHERE organization_id = $1 ORDER BY timestamp DESC LIMIT 50', [organizationId]),
      db.query('SELECT to_email, subject, provider, status, created_at FROM email_logs WHERE organization_id = $1 ORDER BY created_at DESC LIMIT 50', [organizationId]),
    ]);

    // Format logs
    const formattedAudit = auditLogs.rows.map(l => ({ type: 'audit', description: `${l.action} on ${l.entity}`, date: l.created_at }));
    const formattedEmail = emailLogs.rows.map(l => ({ type: 'email', description: `Sent "${l.subject}" to ${l.to_email} via ${l.provider} (${l.status})`, date: l.created_at }));

    // Merge and sort
    const allLogs = [...formattedAudit, ...formattedEmail].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 100);

    res.json({ success: true, data: allLogs });
  } catch (error) {
    next(error);
  }
};

const exportData = async (req, res, next) => {
  try {
    const { format = 'csv', entity = 'payments' } = req.query;
    const context = tenantStore.getStore();
    const organizationId = context?.organizationId;

    let data = [];
    if (entity === 'payments') {
      const result = await db.query(`
        SELECT r.id, r.full_name, r.email, r.ticket_price as amount, r.payment_status as status, r.created_at, e.title as event_title 
        FROM registrations r
        JOIN events e ON r.event_id = e.id
        WHERE e.organization_id = $1 AND r.ticket_price > 0
      `, [organizationId]);
      data = result.rows;
    } else if (entity === 'emails') {
      const result = await db.query(`
        SELECT to_email, subject, status, created_at 
        FROM email_logs 
        WHERE organization_id = $1
      `, [organizationId]);
      data = result.rows;
    } else {
      throw new AppError('Entity not supported for export', 400);
    }

    if (data.length === 0) {
      data = [{ message: 'No data found' }];
    }

    // Create workbook
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Export');
    
    if (data.length > 0) {
      worksheet.columns = Object.keys(data[0]).map(key => ({ header: key, key: key }));
      worksheet.addRows(data.map((row) => Object.fromEntries(Object.entries(row)
        .map(([key, value]) => [key, typeof value === 'string' ? safeSpreadsheetText(value) : value]))));
    }

    if (format === 'xlsx') {
      res.setHeader('Content-Disposition', `attachment; filename="${entity}-export.xlsx"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      const buf = await workbook.xlsx.writeBuffer();
      return res.send(buf);
    } else {
      // CSV
      res.setHeader('Content-Disposition', `attachment; filename="${entity}-export.csv"`);
      res.setHeader('Content-Type', 'text/csv');
      const csv = await workbook.csv.writeBuffer();
      return res.send(`\ufeff${csv.toString('utf-8')}`);
    }
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSuperAdminDashboard,
  getOrganizationDashboard,
  getOrganizationLogs,
  exportData,
};
