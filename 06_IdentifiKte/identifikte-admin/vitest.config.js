import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: __dirname,
    include: ['src/**/*.{test,spec}.{js,jsx,ts,tsx}'],
    exclude: ['staff-mobile/**', 'node_modules/**', 'dist/**'],
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.js'],
    globals: true,
  },
});
