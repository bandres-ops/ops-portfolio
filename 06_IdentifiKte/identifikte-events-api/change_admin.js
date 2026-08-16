require('dotenv').config();
const { Client } = require('pg');
const bcrypt = require('bcryptjs');

const main = async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  
  const oldEmail = 'andres@identifikte.app';
  const newEmail = 'admin@identifikte.app';
  const password = 'Arepill0#';
  
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);

  try {
    const res = await client.query(`
      UPDATE users 
      SET email = $1, password_hash = $2 
      WHERE email = $3 
      RETURNING id, email, role;
    `, [newEmail, passwordHash, oldEmail]);

    if (res.rowCount > 0) {
      console.log('Superadmin actualizado exitosamente:', res.rows[0]);
    } else {
      console.log('No se encontro andres@identifikte.app. Creando/actualizando via seed...');
      const result2 = await client.query(
        `
          INSERT INTO users (email, password_hash, full_name, role, status, organization_id)
          VALUES ($1, $2, $3, 'superadmin', 'active', '00000000-0000-0000-0000-000000000001')
          ON CONFLICT (email) DO UPDATE SET
            password_hash = EXCLUDED.password_hash,
            updated_at = NOW()
          RETURNING id, email, role;
        `,
        [newEmail, passwordHash, 'Super Admin']
      );
      console.log('Superadmin forzado (admin@identifikte.app):', result2.rows[0]);
    }
  } catch (err) {
    console.error(err);
  } finally {
    await client.end();
  }
};

main();
