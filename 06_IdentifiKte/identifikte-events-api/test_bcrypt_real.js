const bcrypt = require('bcryptjs');

async function test() {
  // Hash 'password' with $2a$
  const salt2a = await bcrypt.genSalt(10);
  const hash2a = await bcrypt.hash('password', salt2a);
  
  const hash2y = hash2a.replace('$2b$', '$2y$');
  
  console.log('Original hash:', hash2a);
  console.log('Modified hash:', hash2y);
  
  const valid2a = await bcrypt.compare('password', hash2a);
  console.log('Compare 2a:', valid2a); // Should be true
  
  try {
    const valid2y = await bcrypt.compare('password', hash2y);
    console.log('Compare 2y:', valid2y);
  } catch (err) {
    console.log('Error comparing 2y:', err.message);
  }
}

test();
