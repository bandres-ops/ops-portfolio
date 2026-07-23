require('dotenv').config();

const { Writable } = require('node:stream');
const readline = require('node:readline/promises');
const db = require('../src/config/database');
const { logger } = require('../src/config/logger');
const {
  bootstrapInputSchema,
  createFirstSuperadmin,
} = require('./superadmin-bootstrap');

const writeLine = (message = '') => {
  process.stdout.write(`${message}\n`);
};

const ask = async (rl, prompt) => rl.question(prompt);

const askHidden = async (prompt) => {
  const mutedOutput = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });

  const rl = readline.createInterface({
    input: process.stdin,
    output: mutedOutput,
    terminal: true,
  });

  try {
    process.stdout.write(prompt);
    const answer = await rl.question('');
    writeLine();
    return answer;
  } finally {
    rl.close();
  }
};

const promptForData = async () => {
  const rlEmail = readline.createInterface({ input: process.stdin, output: process.stdout });
  const email = await ask(rlEmail, 'Email: ');
  rlEmail.close();

  const password = await askHidden('Password: ');

  const rlName = readline.createInterface({ input: process.stdin, output: process.stdout });
  const fullName = await ask(rlName, 'Full name: ');
  rlName.close();

  return { email, password, fullName };
};

const printValidationError = (error) => {
  if (error?.issues?.length) {
    error.issues.forEach((issue) => {
      writeLine(`- ${issue.message}`);
    });
    return;
  }

  writeLine(error?.message || 'Input invalido.');
};

const main = async () => {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Este comando requiere una terminal interactiva para solicitar los datos.');
  }

  writeLine('Bootstrap inicial de SuperAdmin');
  writeLine('Completa los datos solicitados para crear el primer usuario superadmin.');
  writeLine();

  const rawInput = await promptForData();
  const parsed = bootstrapInputSchema.safeParse(rawInput);

  if (!parsed.success) {
    printValidationError(parsed.error);
    process.exitCode = 1;
    return;
  }

  const user = await createFirstSuperadmin(parsed.data);

  writeLine();
  writeLine('SuperAdmin creado correctamente.');
  writeLine(`- ID: ${user.id}`);
  writeLine(`- Email: ${user.email}`);
  writeLine(`- Nombre: ${user.full_name}`);
  writeLine(`- Role: ${user.role}`);
  logger.info({ userId: user.id, email: user.email }, 'First superadmin created');
};

main()
  .catch((error) => {
    const message = error?.issues?.length
      ? 'No se pudo validar la informacion ingresada.'
      : error?.message || 'Error inesperado al crear el superadmin.';

    logger.error({ err: error }, 'Failed to create first superadmin');
    writeLine();
    writeLine(`Error: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.pool.end();
  });
