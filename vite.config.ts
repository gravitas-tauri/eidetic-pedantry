import pkg from './package.json' with { type: 'json' }
import { configDefaults, defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  test: { exclude: [...configDefaults.exclude, 'modules/eidetic-pedantry-drive-prototype/**'] },
  base: '/eidetic-pedantry/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __BUILD_TIMESTAMP__: JSON.stringify(new Date().toISOString()) },
  plugins: [vue(), VitePWA({
    registerType: 'prompt',
    injectRegister: null,
    // Lexicon files are fetched only when a note needs them, never at install.
    workbox: {
      clientsClaim: true,
      globIgnores: ['lexicon/**'],
      runtimeCaching: [{
        urlPattern: /\/lexicon\/[a-z]+\/\d{4}-\d{2}-\d{2}(?:T\d{6}\.\d{3}Z)?\/[a-z_-]+\.json$/,
        handler: 'CacheFirst',
        options: { cacheName: 'eidetic-lexicon-files', cacheableResponse: { statuses: [200] } },
      }, {
        urlPattern: /\/lexicon\/[a-z]+\/manifest\.json$/,
        handler: 'NetworkFirst',
        options: { cacheName: 'eidetic-lexicon-manifests', cacheableResponse: { statuses: [200] } },
      }],
    },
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