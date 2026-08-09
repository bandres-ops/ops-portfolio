const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/identifikte' });

async function run() {
  // Check global_email setting
  const globalEmail = await pool.query("SELECT value FROM system_settings WHERE key = 'global_email'");
  console.log('global_email setting:', JSON.stringify(globalEmail.rows[0], null, 2));
  
  // Check org email settings
  const orgEmail = await pool.query("SELECT email_settings FROM organizations LIMIT 1");
  const settings = orgEmail.rows[0]?.email_settings || {};
  // Don't show credentials raw
  const safe = { ...settings, credentials: settings.credentials ? '[ENCRYPTED]' : null };
  console.log('\nOrg email_settings:', JSON.stringify(safe, null, 2));
  
  // Check domain verification status
  console.log('\nDomain verification status:', settings.domain_verification || 'none');
  
  // Check .env for RESEND_API_KEY / SMTP vars
  const envCheck = {
    RESEND_API_KEY: process.env.RESEND_API_KEY ? 'SET' : 'NOT SET',
    SMTP_HOST: process.env.SMTP_HOST || 'NOT SET',
    SMTP_PORT: process.env.SMTP_PORT || 'NOT SET',
    SMTP_USER: process.env.SMTP_USER ? 'SET' : 'NOT SET',
    SMTP_FROM: process.env.SMTP_FROM || 'NOT SET',
  };
  console.log('\n.env vars:', JSON.stringify(envCheck, null, 2));
  
  // Check latest email job error
  const jobs = await pool.query("SELECT id, job_type, recipient_email, status, last_error, attempts FROM email_jobs ORDER BY created_at DESC LIMIT 3");
  console.log('\nRecent email jobs:', JSON.stringify(jobs.rows, null, 2));
  
  process.exit(0);
}
run().catch(console.error);
