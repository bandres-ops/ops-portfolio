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
     'react-refresh/only-export-components': 'off',
    },
  },
  {
    files: [
      'src/hooks/useOperational*.js',
      'src/components/operations/OperationalMapCanvas.jsx',
      'src/components/operations/CheckpointEditor.jsx',
      'src/components/operations/MapPopover.jsx',
      'src/components/operations/StaffLocationPanel.jsx',
      'src/components/operations/view/**/*.{js,jsx}',
      'src/components/operations/layers/**/*.js',
      'src/utils/requestOperationalLocations.js',
      'src/utils/readOperationalLocationResults.js',
      'src/utils/applyOperationalLiveSnapshot.js',
      'src/utils/applyOperationalHistorySnapshot.js',
      'src/utils/createOperationalAttendanceControl.js',
      'src/utils/isInvalidOperationalCheckpoint.js',
      'src/utils/operationalCheckpointData.js',
      'src/utils/operationalAttendanceRows.js',
    ],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 199 }],
      'max-lines-per-function': ['error', { max: 199 }],
      'react-hooks/exhaustive-deps': 'error',
    },
  },
  {
    files: ['src/pages/OperationalMapPage.jsx'],
    rules: {
      complexity: ['error', 20],
      'max-lines': ['error', { max: 299 }],
      'max-lines-per-function': ['error', { max: 299 }],
      'react-hooks/exhaustive-deps': 'error',
    },
  },

])
