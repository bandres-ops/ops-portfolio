import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
const assertProductionApiUrl = (mode) => {
  if (mode !== 'production' && mode !== 'staging') return;

  const env = loadEnv(mode, process.cwd(), '');
  const configuredApiUrl = String(env.VITE_API_URL || '').trim();
  if (mode === 'staging' && (env.VITE_APP_ENV !== 'staging' || !configuredApiUrl)) {
    throw new Error('El build staging requiere VITE_APP_ENV=staging y VITE_API_URL');
  }
  if (!configuredApiUrl) return;

  let parsed;
  try {
    parsed = new URL(configuredApiUrl);
  } catch {
    throw new Error('VITE_API_URL debe ser una URL absoluta válida');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('La API de producción debe utilizar HTTPS');
  }

  if (parsed.username || parsed.password) {
    throw new Error('VITE_API_URL no puede contener credenciales');
  }

  if (mode === 'staging' && /(^|\.)identifikte\.com$/.test(parsed.hostname) && !parsed.hostname.startsWith('api-staging.')) {
    throw new Error('El build staging no puede apuntar a la API productiva');
  }
};

export default defineConfig(({ mode }) => {
  assertProductionApiUrl(mode);

  return {
  plugins: [
    tailwindcss(),
    react()
  ],
  server: { port: 5175, strictPort: true },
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
