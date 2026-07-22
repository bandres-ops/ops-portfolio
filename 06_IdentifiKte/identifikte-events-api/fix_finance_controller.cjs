const fs = require('fs');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-events-api\\src\\controllers\\financeController.js';
let content = fs.readFileSync(file, 'utf8');

// The original buggy lines have a literal newline
const brokenQuery = "const orgRes = await db.query('SELECT o.currency,\n          feePercent, COALESCE((p.limits->>\\'marketplace_fee_percent\\')::numeric, 8) AS fee_percent FROM organizations o LEFT JOIN plans p ON o.active_plan_id = p.id WHERE o.id = $1', [organizationId]);";

const fixedQuery = "const orgRes = await db.query(`SELECT o.currency,\n          COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent FROM organizations o LEFT JOIN plans p ON o.active_plan_id = p.id WHERE o.id = $1`, [organizationId]);";

if (content.includes("const orgRes = await db.query('SELECT o.currency,")) {
  content = content.replace(
    /const orgRes = await db\.query\('SELECT o\.currency,\r?\n          feePercent, COALESCE\(\(p\.limits->>'marketplace_fee_percent'\)::numeric, 8\) AS fee_percent FROM organizations o LEFT JOIN plans p ON o\.active_plan_id = p\.id WHERE o\.id = \$1', \[organizationId\]\);/g,
    fixedQuery
  );
  
  // also handle the one with escaped quotes just in case
  content = content.replace(
    /const orgRes = await db\.query\('SELECT o\.currency,\r?\n          feePercent, COALESCE\(\(p\.limits->>\\'marketplace_fee_percent\\'\)::numeric, 8\) AS fee_percent FROM organizations o LEFT JOIN plans p ON o\.active_plan_id = p\.id WHERE o\.id = \$1', \[organizationId\]\);/g,
    fixedQuery
  );
}

fs.writeFileSync(file, content, 'utf8');
console.log("Fixed financeController.js syntax error");
