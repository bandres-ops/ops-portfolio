require('dotenv').config();
const db = require('../src/config/database');
const bcrypt = require('bcryptjs'); 

const main = async () => {
  const oldEmail = 'drex@krutt.org';
  const newEmail = 'andres@identifikte.app';
  const password = 'Arepill0';
  
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(password, salt);

  const res = await db.query(`
    UPDATE users 
    SET email = $1, password_hash = $2 
    WHERE email = $3 
    RETURNING id, email, role;
  `, [newEmail, passwordHash, oldEmail]);

  if (res.rowCount > 0) {
    console.log('Superadmin actualizado exitosamente:');
    console.log(res.rows[0]);
  } else {
    console.log('Error: No se encontro el usuario drex@krutt.org. Buscando si ya existe andres@identifikte.app...');
    const existing = await db.query(`SELECT id, email, role FROM users WHERE email = $1`, [newEmail]);
    if (existing.rowCount > 0) {
      console.log('El usuario andres@identifikte.app ya existe:', existing.rows[0]);
    }
  }
};

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
