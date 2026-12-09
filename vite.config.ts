import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Gera /widget.js (widget do iPhone, app Scriptable) com as chaves públicas já preenchidas.
function flickWidget(env: Record<string, string>): Plugin {
  const host = env.VITE_FLICK_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
  return {
    name: 'flick-widget',
    apply: 'build',
    generateBundle() {
      const src = readFileSync('widget/flick-widget.js', 'utf8')
        .replace('__SUPABASE_URL__', env.VITE_SUPABASE_URL || '')
        .replace('__SUPABASE_ANON_KEY__', env.VITE_SUPABASE_ANON_KEY || '')
        .replace('__FLICK_URL__', host.replace(/\/$/, ''))
      this.emitFile({ type: 'asset', fileName: 'widget.js', source: src })
    },
  }
}

// O mesmo front-end serve para o app do Windows (Tauri) e para o PWA do iPhone.
export default defineConfig(({ mode }) => ({
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  plugins: [
    react(),
    flickWidget(loadEnv(mode, process.cwd(), '')),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null, // registrado em main.tsx, só fora do Tauri
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      workbox: { navigateFallbackDenylist: [/^\/widget\.js/] }, // abrir /widget.js mostra o código, não o app
      manifest: {
        name: 'Flick',
        short_name: 'Flick',
        description: 'Flick: seus prazos, faculdade, processos seletivos e eventos',
        lang: 'pt-BR',
        theme_color: '#e8508a',
        background_color: '#ffe6ef',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
}))
