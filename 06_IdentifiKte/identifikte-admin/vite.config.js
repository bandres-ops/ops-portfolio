import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { sharedCardAliases } from './sharedCardAliases.js'

import { validateBuildApiConfig } from '../shared/stagingApiConfig.cjs'

export default defineConfig(({ mode }) => {
  validateBuildApiConfig(mode, loadEnv(mode, process.cwd(), ''), { requireProductionHttps: true });

  return {
  plugins: [
    tailwindcss(),
    react()
  ],
  server: { port: 5175, strictPort: true },
  // These shared CommonJS modules also serve the API PDF renderer. Include
  // them explicitly so the dev server exposes browser-compatible exports.
  optimizeDeps: {
    include: Object.keys(sharedCardAliases),
  },
  resolve: {
    alias: sharedCardAliases,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.js'],
    globals: true,
  },
  esbuild: {
    drop: ['console', 'debugger'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
              return 'vendor-react';
            }
            if (id.includes('recharts') || id.includes('d3')) {
              return 'vendor-charts';
            }
            if (id.includes('@zxing')) {
              return 'vendor-scanner';
            }
            if (id.includes('leaflet')) {
              return 'vendor-maps';
            }
            if (id.includes('@dnd-kit')) {
              return 'vendor-dnd';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            return 'vendor';
          }
        }
      }
    }
  }
  };
})
