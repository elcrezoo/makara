import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,svg,png,jpg}'], maximumFileSizeToCacheInBytes: 6_000_000 },
      manifest: {
        name: 'Makara',
        short_name: 'Makara',
        description: 'Video ve fotoğraf düzenleme',
        lang: 'tr',
        display: 'standalone',
        background_color: '#e3e3e3',
        theme_color: '#e3e3e3',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
