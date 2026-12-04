import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import tailwindcss from '@tailwindcss/vite';

import { validateBuildApiConfig } from '../shared/stagingApiConfig.cjs'

export default defineConfig(({ mode }) => {
  validateBuildApiConfig(mode, loadEnv(mode, process.cwd(), ''));
  return {
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'service-worker.js',
      includeAssets: ['identifikte-favicon.ico', 'identifikte-favicon.svg', 'identifikte-favicon-512.png'],
      manifest: {
        id: '/',
        name: 'IdentifiKte',
        short_name: 'IdentifiKte',
        description: 'Gestión de Accesos y Eventos',
        lang: 'es',
        start_url: '/',
        scope: '/',
        theme_color: '#111714',
        background_color: '#111714',
        display: 'standalone',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'identifikte-favicon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,json}'],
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
