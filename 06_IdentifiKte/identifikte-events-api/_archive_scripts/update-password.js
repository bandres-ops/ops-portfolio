const db = require('./src/config/database');
const bcrypt = require('bcryptjs');

async function updatePassword() {
  try {
    const hash = await bcrypt.hash('Arepill0', 10);
    
    await db.query(
      `UPDATE users SET password_hash = $1 WHERE email = 'drex@krutt.org'`,
      [hash]
    );
    console.log('Password updated successfully to Arepill0');
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}
updatePassword();
