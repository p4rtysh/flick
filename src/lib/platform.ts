// Integração com o Windows (Tauri). No navegador/iPhone tudo aqui vira "não faz nada".
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export async function windowAction(action: 'minimize' | 'maximize' | 'close') {
  if (!isTauri) return
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  const w = getCurrentWindow()
  if (action === 'minimize') await w.minimize()
  else if (action === 'maximize') await w.toggleMaximize()
  else {
    // fechar = esconder na bandeja (e pedir ao WebView2 para economizar memória); sair pelo menu da bandeja
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('hide_to_tray').catch(() => w.hide())
  }
}

export async function ensureNotifyPermission(): Promise<boolean> {
  if (isTauri) {
    const n = await import('@tauri-apps/plugin-notification')
    if (await n.isPermissionGranted()) return true
    return (await n.requestPermission()) === 'granted'
  }
  if (!('Notification' in window)) return false
  if (Notification.permission === 'granted') return true
  return (await Notification.requestPermission()) === 'granted'
}

export async function notify(title: string, body: string) {
  if (isTauri) {
    const n = await import('@tauri-apps/plugin-notification')
    n.sendNotification({ title, body })
    return
  }
  if ('Notification' in window && Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) reg.showNotification(title, { body, icon: '/icon-192.png' })
    else new Notification(title, { body, icon: '/icon-192.png' })
  }
}

/** Registra (ou tira) o Flick da inicialização do Windows. Ligar sempre regrava o caminho do programa,
 *  para corrigir um registro antigo (ex.: feito pelo npm run app:dev). No modo dev não mexe em nada. */
export async function setAutostart(on: boolean) {
  if (!isTauri || import.meta.env.DEV) return
  const a = await import('@tauri-apps/plugin-autostart')
  if (on) await a.enable()
  else if (await a.isEnabled()) await a.disable()
}

// ---------------------------------------------------------------- celular (PWA)
const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
/** sistema do aparelho, para mostrar o passo a passo certo */
export const deviceOS: 'ios' | 'android' | 'outro' = /android/i.test(ua) ? 'android'
  : /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) ? 'ios' : 'outro'
/** aberto pelo ícone da tela de início (app instalado), não pelo navegador */
export const isStandalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let installEvent: InstallEvent | null = null
const installListeners = new Set<() => void>()
/** Android/Chrome avisa quando dá para instalar: guardamos o aviso para o botão "instalar o Flick". */
export function listenInstallPrompt() {
  if (typeof window === 'undefined' || isTauri) return
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e as InstallEvent; installListeners.forEach((f) => f()) })
  window.addEventListener('appinstalled', () => { installEvent = null; installListeners.forEach((f) => f()) })
}
export const canPromptInstall = () => installEvent != null
export const onInstallChange = (f: () => void) => { installListeners.add(f); return () => { installListeners.delete(f) } }
export async function promptInstall() {
  if (!installEvent) return false
  await installEvent.prompt()
  const { outcome } = await installEvent.userChoice
  installEvent = null; installListeners.forEach((f) => f())
  return outcome === 'accepted'
}
