require('./src/config/env');
const db = require('./src/config/database');

async function deleteStaff2() {
  const email = 'guzzzb97@gmail.com';
  
  try {
    const usersRes = await db.query(`SELECT id FROM users WHERE email = $1`, [email]);
    if (usersRes.rows.length === 0) return;
    
    const userId = usersRes.rows[0].id;
    await db.query('BEGIN');
    await db.query(`DELETE FROM staff WHERE user_id = $1`, [userId]);
    await db.query(`DELETE FROM auth_refresh_sessions WHERE user_id = $1`, [userId]);
    await db.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await db.query('COMMIT');
    console.log('Deleted PRUEBA 2 successfully.');
  } catch (err) {
    await db.query('ROLLBACK');
    console.error(err);
  } finally {
    db.pool.end();
  }
}

deleteStaff2();
