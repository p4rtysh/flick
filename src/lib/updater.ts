import { useSyncExternalStore } from 'react'
import { isTauri } from './platform'
import type { Update } from '@tauri-apps/plugin-updater'

/** Estado do atualizador do app do PC (versão nova vem pronta do GitHub). */
export type UpdState = {
  current: string | null
  checking: boolean
  lastCheck: number | null
  /** versão nova pronta para instalar */
  available: Update | null
  installing: boolean
  pct: number | null
  error: string | null
}

let state: UpdState = { current: null, checking: false, lastCheck: null, available: null, installing: false, pct: null, error: null }
const subs = new Set<() => void>()
const set = (p: Partial<UpdState>) => { state = { ...state, ...p }; subs.forEach((f) => f()) }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useUpdater = () => useSyncExternalStore(subscribe, () => state)

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function checkForUpdate(): Promise<Update | null> {
  if (!isTauri || state.checking || state.installing) return state.available
  set({ checking: true })
  try {
    if (!state.current) { const { getVersion } = await import('@tauri-apps/api/app'); set({ current: await getVersion() }) }
    const { check } = await import('@tauri-apps/plugin-updater')
    // o GitHub recusa o pedido com "Accept: application/json" (o padrão do plugin)
    const update = await check({ headers: { Accept: '*/*' }, timeout: 30000 })
    set({ available: update, error: null })
    return update
  } catch (e) {
    console.warn('atualizador:', e)
    set({ error: errText(e) })
    return null
  } finally {
    set({ checking: false, lastCheck: Date.now() })
  }
}

export async function installUpdate() {
  const update = state.available
  if (!update || state.installing) return
  set({ installing: true, pct: null, error: null })
  try {
    let total = 0, got = 0
    await update.downloadAndInstall((e) => {
      if (e.event === 'Started') total = e.data.contentLength ?? 0
      else if (e.event === 'Progress') { got += e.data.chunkLength; if (total) set({ pct: Math.min(100, Math.round((got / total) * 100)) }) }
    })
    // no Windows o instalador já fecha e reabre o Flick; isto é só por garantia
    const { relaunch } = await import('@tauri-apps/plugin-process')
    await relaunch()
  } catch (e) {
    set({ installing: false, error: errText(e) })
  }
}

const EVERY_MS = 30 * 60 * 1000 // procura a cada 30 min
const ON_FOCUS_MS = 10 * 60 * 1000 // e ao voltar para a janela, se faz 10 min

/** Liga as procuras automáticas. Devolve a função de desligar. */
export function startUpdater(onManualResult: (text: string) => void) {
  if (!isTauri) return () => {}
  const first = setTimeout(() => void checkForUpdate(), 5000)
  const timer = setInterval(() => void checkForUpdate(), EVERY_MS)
  const focus = () => { if (!state.lastCheck || Date.now() - state.lastCheck > ON_FOCUS_MS) void checkForUpdate() }
  window.addEventListener('focus', focus)
  let unlisten: (() => void) | undefined, gone = false
  // "Atualizar Flick" na bandeja: procura agora e já instala
  void import('@tauri-apps/api/event').then(({ listen }) => listen('flick://check-update', async () => {
    const u = await checkForUpdate()
    if (u) void installUpdate()
    else onManualResult(state.error ? `Não consegui procurar atualização: ${state.error}` : `O Flick já está na versão mais nova (v${state.current}).`)
  }).then((u) => { if (gone) u(); else unlisten = u }))
  return () => { gone = true; clearTimeout(first); clearInterval(timer); window.removeEventListener('focus', focus); unlisten?.() }
}
