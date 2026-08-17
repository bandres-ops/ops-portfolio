import bcrypt from 'bcryptjs';

const hash = '$2b$12$feYEK0d/oVlITDuHFkxKHOmFyourSSyk/Cle081mg8APKYXFTMnru';
const pwd = 'Arepill0#';

console.log(bcrypt.compareSync(pwd, hash));
