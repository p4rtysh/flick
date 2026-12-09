import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/pixelify-sans/500.css'
import '@fontsource/pixelify-sans/600.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import './styles/theme.css'
import './styles/app.css'
import './styles/motion.css'
import App from './App.tsx'
import { cachedTheme, initCloud } from './lib/store'
import { isTauri, listenInstallPrompt } from './lib/platform'
import { finishConnectFromUrl } from './lib/spotify'
import { restoreVault } from './lib/vault'

document.documentElement.dataset.theme = cachedTheme()

// service worker só no navegador/celular (no app do Windows não precisa)
listenInstallPrompt()
if (!isTauri) import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }))

// voltou da autorização do Spotify? troca o código pelo token antes de abrir o app
void Promise.all([finishConnectFromUrl().catch(() => false), restoreVault()]).finally(() => {
  initCloud()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
