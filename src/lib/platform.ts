// Integração com o Windows (Tauri). No navegador/iPhone tudo aqui vira "não faz nada".
export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

export async function windowAction(action: 'minimize' | 'maximize' | 'close') {
  if (!isTauri) return
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  const w = getCurrentWindow()
  if (action === 'minimize') await w.minimize()
  else if (action === 'maximize') await w.toggleMaximize()
  else await w.hide() // fechar = esconder na bandeja; sair pelo menu da bandeja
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
