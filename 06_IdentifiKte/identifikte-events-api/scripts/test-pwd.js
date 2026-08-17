import bcrypt from 'bcryptjs';

const hash = '$2b$12$HR/4u2LMm5ZFnk1IxiZtqOrv56av5U.kz.V7K7PVASZ/aRYMPKNia';
const pwd = 'lalujaneta2026';

console.log(bcrypt.compareSync(pwd, hash));
