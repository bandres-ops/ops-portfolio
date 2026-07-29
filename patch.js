const fs = require('fs');
const file = '06_IdentifiKte/identifikte-admin/src/pages/AuditLogPage.jsx';
let content = fs.readFileSync(file, 'utf8');
content = content.replace('setLogs(response.data.data.logs || []);', 'const allLogs = response.data.data.logs || []; setLogs(allLogs.filter(log => log.role !== "staff"));');
fs.writeFileSync(file, content);
