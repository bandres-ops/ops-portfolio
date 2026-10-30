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
