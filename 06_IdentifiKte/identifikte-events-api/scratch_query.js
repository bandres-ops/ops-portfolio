const db = require('./src/config/database');

async function main() {
  try {
    const res = await db.query('SELECT * FROM plans');
    console.log("PLANS: " + JSON.stringify(res.rows, null, 2));
    
    const orgs = await db.query(`
      SELECT p.name, p.id as plan_id, COUNT(o.id) as count 
      FROM plans p
      LEFT JOIN organizations o ON o.active_plan_id = p.id
      GROUP BY p.name, p.id
    `);
    console.log("Organizations per plan:", JSON.stringify(orgs.rows, null, 2));
    
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}

main();
