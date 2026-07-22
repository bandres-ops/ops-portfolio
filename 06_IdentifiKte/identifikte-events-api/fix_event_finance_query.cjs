const fs = require('fs');
const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-events-api\\src\\controllers\\financeController.js';
let content = fs.readFileSync(file, 'utf8');

const regex = /'SELECT o\.currency FROM organizations o JOIN events e ON e\.organization_id = o\.id WHERE e\.id = \$1'/;

const replacement = `\`SELECT o.currency, COALESCE((p.limits->>'marketplace_fee_percent')::numeric, 8) AS fee_percent 
       FROM organizations o 
       JOIN events e ON e.organization_id = o.id 
       LEFT JOIN plans p ON o.active_plan_id = p.id 
       WHERE e.id = $1\``;

if (regex.test(content)) {
  content = content.replace(regex, replacement);
  fs.writeFileSync(file, content, 'utf8');
  console.log("Successfully updated getEventFinanceDashboard query");
} else {
  console.log("Could not find the target query to replace");
}
