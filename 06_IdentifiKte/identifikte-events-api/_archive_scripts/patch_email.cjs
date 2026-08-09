const fs = require('fs');
const path = require('path');

const adminCtrlPath = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-events-api\\src\\controllers\\adminController.js';
let adminCtrl = fs.readFileSync(adminCtrlPath, 'utf8');

adminCtrl = adminCtrl.replace(
  'e.settings AS event_settings\\n        FROM registrations r\\n        INNER JOIN events e ON e.id = r.event_id',
  'e.settings AS event_settings,\\n          o.logo_url AS org_logo_url\\n        FROM registrations r\\n        INNER JOIN events e ON e.id = r.event_id\\n        LEFT JOIN organizations o ON e.organization_id = o.id'
);
fs.writeFileSync(adminCtrlPath, adminCtrl);


const emailSvcPath = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-events-api\\src\\services\\registrationEmail.js';
let emailSvc = fs.readFileSync(emailSvcPath, 'utf8');

// Fix preheader escaped variable
emailSvc = emailSvc.replace(
  /preheader: \`Confirmamos tu pago para \\\$\\{eventName\\}\./,
  'preheader: `Confirmamos tu pago para ${eventName}.'
);

// Fix org logo mapping
emailSvc = emailSvc.replace(
  /const orgSettings = event\?\.settings \|\| registration\?\.event_settings \|\| \{\};\n\s*const orgLogoUrl = escapeHtml\(orgSettings\.logo_url \|\| ''\);/,
  `const orgLogoUrl = escapeHtml(event?.org_logo_url || registration?.org_logo_url || '');`
);

// Fix QR attachment stream to buffer
emailSvc = emailSvc.replace(
  /const qrStream = await StorageFactory\.getInstance\(\)\.getStream\(qrKey\);/g,
  `const qrStream = await StorageFactory.getInstance().getStream(qrKey);
  const qrBuffer = await new Promise((resolve, reject) => {
    const chunks = [];
    qrStream.on('data', chunk => chunks.push(chunk));
    qrStream.on('end', () => resolve(Buffer.concat(chunks)));
    qrStream.on('error', reject);
  });`
);
emailSvc = emailSvc.replace(/content: qrStream,/g, 'content: qrBuffer,');

fs.writeFileSync(emailSvcPath, emailSvc);

console.log("Patched adminController and registrationEmail");
