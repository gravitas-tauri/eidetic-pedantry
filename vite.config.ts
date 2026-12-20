import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/eidetic-pedantry/',
  define: { __BUILD_TIMESTAMP__: JSON.stringify(new Date().toISOString()) },
  plugins: [vue(), VitePWA({
    registerType: 'prompt',
    injectRegister: null,
    workbox: { clientsClaim: true },
    includeAssets: ['icons/apple-touch-icon.png'],
    manifest: {
      name: 'Eidetic Pedantry',
      short_name: 'Eidetic',
      start_url: '/eidetic-pedantry/',
      scope: '/eidetic-pedantry/',
      display: 'standalone',
      theme_color: '#006B63',
      background_color: '#FAF8F3',
      icons: [
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
  })],
})