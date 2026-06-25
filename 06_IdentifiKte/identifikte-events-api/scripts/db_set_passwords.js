require('dotenv').config();
const db = require('../src/config/database');
const { hashPassword } = require('../src/controllers/authController');

async function main() {
  try {
    const newPassword = 'Password123!';
    const passwordHash = await hashPassword(newPassword);

    console.log("Updating password for jarkov@krutt.org (admin)...");
    await db.query(
      "UPDATE users SET password_hash = $1 WHERE email = 'jarkov@krutt.org'",
      [passwordHash]
    );
    console.log("Admin password updated to 'Password123!'");

    console.log("Updating password for maria@garcia.com (staff)...");
    await db.query(
      "UPDATE users SET password_hash = $1 WHERE email = 'maria@garcia.com'",
      [passwordHash]
    );
    console.log("Staff password updated to 'Password123!'");

  } catch (err) {
    console.error("Error setting passwords:", err);
  } finally {
    await db.pool.end();
  }
}

main();
