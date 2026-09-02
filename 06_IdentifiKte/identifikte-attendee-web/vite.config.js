import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import tailwindcss from '@tailwindcss/vite';

const assertStagingApiUrl = (mode) => {
  if (mode !== 'staging') return;
  const env = loadEnv(mode, process.cwd(), '');
  const value = String(env.VITE_API_URL || '').trim();
  if (env.VITE_APP_ENV !== 'staging' || !value) {
    throw new Error('El build staging requiere VITE_APP_ENV=staging y VITE_API_URL');
  }
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || /localhost|127\.0\.0\.1|10\.0\.2\.2/.test(parsed.hostname)) {
    throw new Error('La API de staging debe usar HTTPS y un host remoto');
  }
  if (parsed.hostname === 'api.identifikte.com') {
    throw new Error('El build staging no puede apuntar a la API productiva');
  }
};

export default defineConfig(({ mode }) => {
  assertStagingApiUrl(mode);
  return {
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['identifikte-favicon.ico', 'identifikte-favicon.svg', 'identifikte-favicon-512.png'],
      manifest: {
        name: 'IdentifiKte',
        short_name: 'IdentifiKte',
        description: 'Gestión de Accesos y Eventos',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        icons: [
          {
            src: 'identifikte-favicon-512.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'identifikte-favicon-512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'identifikte-favicon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,json}'],
        runtimeCaching: [
          {
            urlPattern: /^\/api\/attendee\/profile\/history$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'wallet-history-cache',
              expiration: {
                maxEntries: 1,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          }
        ]
      }
    })
  ],
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.js'],
    globals: true,
  }
  };
});
