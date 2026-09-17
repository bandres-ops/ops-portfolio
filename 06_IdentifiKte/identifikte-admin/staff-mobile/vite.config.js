import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const assertStagingApiUrl = (mode) => {
  if (mode !== 'staging') return;
  const env = loadEnv(mode, process.cwd(), '')
  const value = String(env.VITE_API_URL || '').trim()
  if (env.VITE_APP_ENV !== 'staging' || !value) {
    throw new Error('El build staging requiere VITE_APP_ENV=staging y VITE_API_URL')
  }
  const parsed = new URL(value)
  if (parsed.protocol !== 'https:' || /localhost|127\.0\.0\.1|10\.0\.2\.2/.test(parsed.hostname)) {
    throw new Error('La API de staging debe usar HTTPS y un host remoto')
  }
  if (parsed.hostname === 'api.identifikte.com') {
    throw new Error('El build staging no puede apuntar a la API productiva')
  }
}

export default defineConfig(({ mode }) => ({
  ...assertStagingApiUrl(mode),
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'IdentifiKte Staff',
        short_name: 'IdentifiKte',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        icons: [
          {
            src: '/favicon.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          },
          {
            src: '/favicon.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
  server: { 
    port: 5174, 
    strictPort: true 
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.js'],
    globals: true,
  }
}))
