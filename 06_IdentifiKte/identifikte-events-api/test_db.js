require('dotenv').config(); 
const db = require('./src/config/database'); 
const { runWithTenantContext, tenantStore } = require('./src/middleware/tenantContext'); 

async function test() { 
  runWithTenantContext({ bypassRLS: true }, async () => { 
    try { 
      console.log('Context before query:', tenantStore.getStore());
      
      const client = await db.pool.connect();
      console.log('Client acquired');
      const testRes = await client.query("SHOW app.is_superadmin");
      console.log('Session variable app.is_superadmin:', testRes.rows);
      client.release();

      const result = await db.query("SELECT email, password_hash, status FROM users LIMIT 5"); 
      console.log('Users found:', result.rows.length); 
    } catch(err) { 
      console.error(err); 
    } finally { 
      process.exit(); 
    } 
  }); 
} 

test();
