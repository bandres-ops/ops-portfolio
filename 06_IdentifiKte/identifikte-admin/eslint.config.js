import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'staff-mobile']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      'no-unused-vars': 'warn',
      'no-constant-binary-expression': 'off',
      'react-hooks/static-components': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/immutability': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/incompatible-library': 'off',
      'react-hooks/preserve-manual-memoization': 'off',
      'react-hooks/set-state-in-effect': 'off',
      'no-empty': 'off',
      'preserve-caught-error': 'off',
      'react-hooks/exhaustive-deps': 'warn',
      'react-hooks/set-state-in-effect': 'off',
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: [
      'src/components/reports/finance/**/*.{js,jsx}',
      'src/components/reports/FinancialReportCharts.jsx',
      'src/components/reports/EventFinancialSummary.jsx',
      'src/components/reports/OrganizationFinancialSummary.jsx',
      'src/components/reports/FinancialReportFilters.jsx',
      'src/components/reports/FinancialExportButton.jsx',
      'src/hooks/useFinancialReport.js',
      'src/hooks/useFinancialReportNavigation.js',
      'src/utils/financialReportFormatting.js',
    ],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 199 }],
      'max-lines-per-function': ['error', { max: 199 }],
    },
  },
  {
    files: ['src/pages/FinancialDashboardPage.jsx'],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 299 }],
      'max-lines-per-function': ['error', { max: 299 }],
    },
  },

])
