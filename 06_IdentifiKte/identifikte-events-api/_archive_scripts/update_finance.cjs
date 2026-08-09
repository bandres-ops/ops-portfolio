const fs = require('fs');

const financeFile = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-events-api\\src\\controllers\\financeController.js';
let financeContent = fs.readFileSync(financeFile, 'utf8');

// Update getOwnerFinanceDashboard
financeContent = financeContent.replace(
  "const orgRes = await db.query('SELECT currency FROM organizations WHERE id = $1', [organizationId]);",
  "const orgRes = await db.query('SELECT o.currency, COALESCE((p.limits->>\\'marketplace_fee_percent\\')::numeric, 8) AS fee_percent FROM organizations o LEFT JOIN plans p ON o.active_plan_id = p.id WHERE o.id = $1', [organizationId]);"
);

financeContent = financeContent.replace(
  "const currency = orgRes.rows[0]?.currency || 'ARS';",
  "const currency = orgRes.rows[0]?.currency || 'ARS';\n    const feePercent = orgRes.rows[0]?.fee_percent || 8;"
);

financeContent = financeContent.replace(
  "currency,",
  "currency,\n          feePercent,"
);

// Update getEventFinanceDashboard
financeContent = financeContent.replace(
  "const orgRes = await db.query(\n      'SELECT o.currency FROM organizations o JOIN events e ON e.organization_id = o.id WHERE e.id = $1',\n      [eventId]\n    );",
  "const orgRes = await db.query(\n      'SELECT o.currency, COALESCE((p.limits->>\\'marketplace_fee_percent\\')::numeric, 8) AS fee_percent FROM organizations o LEFT JOIN plans p ON o.active_plan_id = p.id JOIN events e ON e.organization_id = o.id WHERE e.id = $1',\n      [eventId]\n    );"
);

financeContent = financeContent.replace(
  "report.summary.currency = orgRes.rows[0]?.currency || 'ARS';",
  "report.summary.currency = orgRes.rows[0]?.currency || 'ARS';\n    report.summary.feePercent = orgRes.rows[0]?.fee_percent || 8;"
);

fs.writeFileSync(financeFile, financeContent, 'utf8');
console.log("Updated financeController.js successfully!");
