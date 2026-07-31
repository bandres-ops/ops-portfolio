require('dotenv').config();
const db = require('../src/config/database');

const main = async () => {
  const res = await db.query(`
    UPDATE users 
    SET full_name = 'Andres' 
    WHERE email = 'andres@identifikte.app' 
    RETURNING id, email, full_name;
  `);

  if (res.rowCount > 0) {
    console.log('Nombre actualizado exitosamente:', res.rows[0]);
  } else {
    console.log('Error: No se encontro el usuario andres@identifikte.app');
  }
};

main().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
