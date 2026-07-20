const db = require('./src/config/database');

async function q() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        key VARCHAR(100) PRIMARY KEY,
        value JSONB NOT NULL DEFAULT '{}',
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
    
    await db.query(`
      INSERT INTO system_settings (key, value) VALUES 
        ('global_billing', '{"enabled": false, "marketplace_fee": 0, "mercadopago_token": ""}'::jsonb),
        ('global_email', '{"enabled": false, "provider": "smtp", "from_email": "", "credentials": {}}'::jsonb)
      ON CONFLICT (key) DO NOTHING;
    `);
    
    console.log('system_settings table created and seeded.');
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}
q();
