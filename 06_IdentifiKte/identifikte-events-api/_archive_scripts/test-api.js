const { Client } = require('pg');
const client = new Client('postgresql://admin:admin@localhost:5432/identifikte_db');
async function test() {
  try {
    await client.connect();
    
    console.log("Testing Metrics...");
    const mrrResult = await client.query(`
      SELECT COALESCE(SUM(p.price), 0) as mrr
      FROM subscriptions s
      JOIN plans p ON s.plan_id = p.id
      WHERE s.status = 'active'
    `);
    console.log("Metrics OK");

    console.log("Testing Organizations...");
    const orgs = await client.query('SELECT * FROM organizations');
    console.log("Organizations OK");
    
    console.log("Testing Plans...");
    const plans = await client.query('SELECT * FROM plans');
    console.log("Plans OK");
    
  } catch(e) {
    console.error("DB Error:", e.message);
  } finally {
    await client.end();
  }
}
test();
