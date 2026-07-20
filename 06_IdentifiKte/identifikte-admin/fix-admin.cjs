const fs = require('fs');
let c = fs.readFileSync('src/pages/SuperAdminPage.jsx', 'utf8');
c = c.replace('import { CalendarDays', 'import { Calendar, CalendarDays');
c = c.replace('<Card className="bg-surface-elevated">', '<Card className="bg-surface-elevated p-6">');
c = c.replace(/h-48/g, 'py-8');
fs.writeFileSync('src/pages/SuperAdminPage.jsx', c, 'utf8');
console.log('Fixed SuperAdminPage.jsx');
