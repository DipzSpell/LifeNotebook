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
      manifest: {
        id: '/',
        name: 'LifeNotebook',
        short_name: 'LNbook',
        description: 'Track your habits, fitness, mood, tasks and grow every day.',
        lang: 'en',
        categories: ['productivity', 'health', 'lifestyle'],
        theme_color: '#FFFFFF',
        background_color: '#FFFFFF',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Shown when the icon is held down. The Android app's own are in shortcuts.xml
        shortcuts: [
          { name: 'Daily log', url: '/#/log' },
          { name: 'Habits', url: '/#/habits' },
          { name: 'Tasks', url: '/#/todo' },
          { name: 'Fitness', url: '/#/fitness' },
        ].map(shortcut => ({ ...shortcut, icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] })),
        // Shown by the browser when it offers to install LNbook
        screenshots: [
          { src: 'share/today.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Today' },
          { src: 'share/habits.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Habits' },
          { src: 'share/stats.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Stats' },
          { src: 'share/computer.png', sizes: '1280x800', type: 'image/png', form_factor: 'wide', label: 'On a computer' },
        ],
      },
      workbox: {
        importScripts: ['notification-sw.js'], // opens the right page on notification tap
        // The whole app is one page. Anything else (the APK, /api, other pages) comes from the server
        navigateFallbackAllowlist: [/^\/(index\.html)?(\?|$)/],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,xlsx}'],
        globIgnores: [
          '**/node_modules/**', 'share/**', '404.html',
          // The 3D scene on the landing page: 5 MB, and it needs the internet anyway
          'assets/{react-spline,physics,opentype,gaussian-splat-compression,process,navmesh,howler,boolean,ui}-*.js',
        ],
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
