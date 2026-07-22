const fs = require('fs');

const emailSvcPath = 'c:\\Users\\guzzz\\OneDrive\\Documents\\Github\\ops-portfolio\\06_IdentifiKte\\identifikte-events-api\\src\\services\\registrationEmail.js';
let emailSvc = fs.readFileSync(emailSvcPath, 'utf8');

const injectionCode = `
  const organizationId = event?.organization_id || registration?.organization_id;
  if (!event?.org_logo_url && !registration?.org_logo_url && organizationId) {
    try {
      const db = require('../config/database');
      const orgRes = await db.query('SELECT logo_url FROM organizations WHERE id = $1', [organizationId]);
      if (orgRes.rows[0]?.logo_url) {
        if (event) event.org_logo_url = orgRes.rows[0].logo_url;
      }
    } catch(e) {
      console.error("Error fetching org logo for email", e);
    }
  }
`;

// Insert the injection code at the beginning of sendRegistrationQrEmail
emailSvc = emailSvc.replace(
  /const sendRegistrationQrEmail = async \(payload\) => \{\n  const \{ registration, event \} = payload;/g,
  `const sendRegistrationQrEmail = async (payload) => {\n  const { registration, event } = payload;\n${injectionCode}`
);

fs.writeFileSync(emailSvcPath, emailSvc);
console.log("Patched registrationEmail with DB fallback");
