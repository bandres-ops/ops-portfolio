const fs = require('fs');

const file = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-admin\\src\\App.jsx';
let content = fs.readFileSync(file, 'utf8');

// Import
content = content.replace(
  "import { AuthProvider, useAuth } from './context/AuthContext';",
  "import { AuthProvider, useAuth } from './context/AuthContext';\nimport { SessionTimeout } from './components/layout/SessionTimeout';"
);

// Add to App function
content = content.replace(
  /<AuthProvider>\n\s*<ToastProvider>\n\s*<AppRoutes \/>\n\s*<\/ToastProvider>\n\s*<\/AuthProvider>/,
  "<AuthProvider>\n          <SessionTimeout />\n          <ToastProvider>\n            <AppRoutes />\n          </ToastProvider>\n        </AuthProvider>"
);

fs.writeFileSync(file, content, 'utf8');
console.log("Updated App.jsx with SessionTimeout");
