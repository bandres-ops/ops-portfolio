const fs = require('fs');
const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-events-api\\src\\controllers\\financeController.js';
let content = fs.readFileSync(file, 'utf8');

// 1. Fix the getEventFinanceDashboard query
content = content.replace(
  /'SELECT o\.currency FROM organizations o JOIN events e ON e\.organization_id = o\.id WHERE e\.id = \$1'/g,
  `\`SELECT o.currency, COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent 
       FROM organizations o 
       JOIN events e ON e.organization_id = o.id 
       LEFT JOIN plans p ON o.active_plan_id = p.id 
       WHERE e.id = $1\``
);

// 2. Fix the getOwnerFinanceDashboard summary object to include feePercent
content = content.replace(
  /summary:\s*\{\s*currency,\s*totalIncome,/g,
  `summary: {\n          currency,\n          feePercent,\n          totalIncome,`
);

fs.writeFileSync(file, content, 'utf8');
console.log("Successfully patched financeController.js");
