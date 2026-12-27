import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// The Android app reads this file from the website to see if there is a newer APK
const appVersionFile = {
  name: 'app-version',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'app-version.json', source: readFileSync(new URL('./src/lib/appVersion.json', import.meta.url), 'utf8') })
  },
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    appVersionFile,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
      manifest: {
        name: 'LifeNotebook',
        short_name: 'LNbook',
        description: 'Track your habits, fitness, mood, tasks and grow every day.',
        theme_color: '#FFFFFF',
        background_color: '#FFFFFF',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        importScripts: ['notification-sw.js'], // opens the right page on notification tap
        navigateFallbackDenylist: [/\.apk$/, /^\/app-login\.html/], // not pages of the app
        globPatterns: ['**/*.{js,css,html,ico,png,svg,xlsx}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
})
