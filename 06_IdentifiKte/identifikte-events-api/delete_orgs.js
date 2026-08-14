require('dotenv').config();
const db = require('./src/config/database');

async function run() {
  const client = await db.pool.connect();
  try {
    const keepIds = [
      '77921966-a059-4d63-99a3-5b6b1eff979e', // La Lujaneta
      '00000000-0000-0000-0000-000000000001'  // Default Organization
    ];

    await client.query('BEGIN');

    const res = await client.query('SELECT id, name FROM organizations WHERE id != $1 AND id != $2', keepIds);
    const orgsToDelete = res.rows;

    if (orgsToDelete.length === 0) {
      console.log('No organizations to delete.');
      await client.query('COMMIT');
      process.exit(0);
    }

    console.log('Deleting the following organizations and all their cascading data:');
    orgsToDelete.forEach(org => console.log(`- ${org.name} (${org.id})`));

    const idsToDelete = orgsToDelete.map(o => o.id);
    
    // Most tables have ON DELETE CASCADE. 
    // We will delete from organizations. If it fails due to foreign keys, we delete those specifically.
    try {
      await client.query('DELETE FROM organizations WHERE id = ANY($1)', [idsToDelete]);
    } catch (err) {
      console.log('Cascade failed. Attempting manual deletion...');
      
      for (const org of orgsToDelete) {
        // Tables that reference events or organizations
        const queries = [
          'DELETE FROM event_coupons WHERE event_id IN (SELECT id FROM events WHERE organization_id = $1)',
          'DELETE FROM audit_logs WHERE organization_id = $1',
          'DELETE FROM event_audit_logs WHERE event_id IN (SELECT id FROM events WHERE organization_id = $1)',
          'DELETE FROM registrations WHERE organization_id = $1',
          'DELETE FROM users WHERE organization_id = $1',
          'DELETE FROM staff_members WHERE organization_id = $1',
          'DELETE FROM custom_domains WHERE organization_id = $1',
          'DELETE FROM billing_details WHERE organization_id = $1',
          'DELETE FROM saas_invoices WHERE organization_id = $1',
          'DELETE FROM events WHERE organization_id = $1',
          'DELETE FROM organizations WHERE id = $1',
        ];

        for (const query of queries) {
          try {
             await client.query(query, [org.id]);
          } catch(e) {
             console.log(`Query failed: ${query} - ${e.message}`);
          }
        }
      }
    }

    await client.query('COMMIT');
    console.log('Deleted successfully.');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error:', e);
  } finally {
    client.release();
    process.exit(0);
  }
}

run();
