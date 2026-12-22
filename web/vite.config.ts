import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Settings from web/.env (see .env.example). The '' prefix loads every variable here in the
  // config only; the app itself would only see VITE_ ones.
  const env = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '')

  // Under the home screen icon and in the browser tab. The staging build calls itself
  // "Mano Staging", so the two are easy to tell apart on a phone.
  const appName = env.MANO_APP_NAME || 'Mano'

  return {
    plugins: [
      vue(),
      {
        name: 'mano-app-name',
        transformIndexHtml: (html) => html.replaceAll('%APP_NAME%', appName),
      },
      vueDevTools(),
      tailwindcss(),
      VitePWA({
        // A new version waits until the app says so: UpdateBanner offers "Bijwerken", so a
        // reload never comes in the middle of typing a plan
        registerType: 'prompt',
        // Registered by the app itself (useRegisterSW in UpdateBanner), not by an injected script
        injectRegister: false,
        workbox: {
          // The service worker answers page loads with index.html (for offline use). Not for
          // the API: /api/docs must reach the server.
          navigateFallbackDenylist: [/^\/api\//],
        },
        includeAssets: ['favicon.ico', 'icon.svg', 'apple-touch-icon-180x180.png'],
        manifest: {
          id: '/',
          name: appName,
          short_name: appName,
          description: 'Our shared month overview: work shifts and plans at a glance',
          lang: 'nl',
          theme_color: '#4f46e5',
          background_color: '#ffffff',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          // PNGs generated from public/icon.svg by `pnpm generate-icons`
          icons: [
            { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'maskable-icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      // In development, send API calls to the API server (`pnpm dev:server`), so the frontend
      // and API share one origin like they will in production.
      proxy: {
        '/api': env.MANO_API_URL || 'http://127.0.0.1:3000',
      },
    },
  }
})
