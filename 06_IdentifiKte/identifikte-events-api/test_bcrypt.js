const bcrypt = require('bcryptjs');
async function test() {
  const hash = '$2y$10$wE/.7.Y9O3a8L0E/hI5vG.3s.C63M29V/f43z247o58p7X6.8o8'; // Example $2y$ hash
  // This is a fake hash, but let's see if bcryptjs throws an error when trying to compare it
  try {
    const valid = await bcrypt.compare('password', hash);
    console.log('Compare worked, valid:', valid);
  } catch (err) {
    console.log('Error comparing:', err.message);
  }
}
test();
