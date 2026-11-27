import js from '@eslint/js';
import globals from 'globals';
import { defineConfig, globalIgnores } from 'eslint/config';

const vitestGlobals = {
  afterAll: 'readonly',
  afterEach: 'readonly',
  beforeAll: 'readonly',
  beforeEach: 'readonly',
  describe: 'readonly',
  expect: 'readonly',
  it: 'readonly',
  test: 'readonly',
  vi: 'readonly',
};

export default defineConfig([
  globalIgnores(['**/node_modules/**', '**/dist/**', '**/coverage/**']),
  {
    files: ['src/**/*.js', 'scripts/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.node,
      sourceType: 'commonjs',
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'no-empty': 'off',
      'no-useless-assignment': 'off',
      'no-useless-catch': 'off',
      'preserve-caught-error': 'off',
    },
  },
  {
    files: ['tests/**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: {
        ...globals.node,
        ...vitestGlobals,
      },
      sourceType: 'module',
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'no-empty': 'off',
      'no-useless-assignment': 'off',
      'no-useless-catch': 'off',
      'preserve-caught-error': 'off',
    },
  },
  {
    files: [
      'scripts/build.js',
      'scripts/migrate.js',
      'scripts/migrationCatalog.js',
      'scripts/migrationState.js',
      'scripts/migrationChecksum.js',
      'scripts/validate-migrations.js',
    ],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      globals: globals.node,
      sourceType: 'commonjs',
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      'no-empty': 'off',
      'no-useless-assignment': 'off',
      'no-useless-catch': 'off',
      'preserve-caught-error': 'off',
    },
  },
  {
    files: [
      'src/controllers/adminController.js',
      'src/controllers/admin/**/*.js',
      'src/services/admin/**/*.js',
      'src/services/controllerSupport/admin/**/*.js',
    ],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 199 }],
      'max-lines-per-function': ['error', { max: 199 }],
    },
  },
  { files: ['src/controllers/admin/**/*.js'], rules: { 'max-lines-per-function': ['error', { max: 99 }] } },
  {
    files: [
      'src/controllers/superadminController.js',
      'src/controllers/superadmin/**/*.js',
      'src/services/superadmin/**/*.js',
      'src/services/controllerSupport/superadmin/**/*.js',
      'src/repositories/superadmin/**/*.js',
    ],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 199 }],
      'max-lines-per-function': ['error', { max: 199 }],
    },
  },
  {
    files: ['src/controllers/superadmin/**/*.js'],
    rules: { 'max-lines-per-function': ['error', { max: 99 }] },
  },
  {
    files: [
      'src/controllers/authController.js',
      'src/controllers/auth/**/*.js',
      'src/services/auth/**/*.js',
      'src/services/controllerSupport/auth/**/*.js',
    ],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 199 }],
      'max-lines-per-function': ['error', { max: 199 }],
    },
  },
  { files: ['src/controllers/auth/**/*.js'], rules: { 'max-lines-per-function': ['error', { max: 99 }] } },
  {
    files: ['src/services/checkout/**/*.js', 'src/services/payments/**/*.js', 'src/repositories/paymentWebhookRepository.js', 'src/controllers/mercadoPagoController.js'],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 199 }],
      'max-lines-per-function': ['error', { max: 199 }],
    },
  },
  {
    files: ['src/controllers/mercadoPagoController.js'],
    rules: { 'max-lines-per-function': ['error', { max: 99 }] },
  },
  {
    files: ['tests/helpers/mercadoPagoHarness.cjs', 'tests/helpers/payment*.cjs'],
    extends: [js.configs.recommended],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
    rules: { complexity: ['error', 20], 'max-lines': ['error', { max: 199 }], 'max-lines-per-function': ['error', { max: 199 }] },
  },
  {
    files: [
      'src/services/finance/**/*.js',
      'src/services/FinanceExportService.js',
      'src/repositories/PlatformFinanceRepository.js',
      'src/repositories/finance/**/*.js',
      'src/controllers/financeController.js',
      'src/workers/financeWorker.js',
    ],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 199 }],
      'max-lines-per-function': ['error', { max: 149 }],
    },
  },
  {
    files: ['src/controllers/financeController.js'],
    rules: { 'max-lines-per-function': ['error', { max: 99 }] },
  },
]);
