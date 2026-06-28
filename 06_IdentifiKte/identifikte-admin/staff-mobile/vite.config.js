import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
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
        icons: [] // TO BE ADDED IN PRODUCTION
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
})
