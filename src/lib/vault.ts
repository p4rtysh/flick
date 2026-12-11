import { isTauri } from './platform'
import type { CustomRule } from './types'

/** Conexões guardadas também num arquivo do Flick (a memória da janela muda entre o modo dev e o app instalado). */
const KEYS = ['flick.google', 'flick.notion', 'flick.mailcache', 'flick.custom', 'flick.ics', 'flick.supabase']
/** cópia dos ajustes do modo dev (para recuperar regras do Gmail que se perderam) */
const DEV_SETTINGS = 'flick.devSettings'
const DEV_RULES_DONE = 'flick.devRulesImported'

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke<T>(cmd, args)
}

/** o que está no arquivo (inclusive chaves que não são da memória da janela) */
let file: Record<string, string> = {}

/** dono das conexões e pacotes guardados de outras contas do Flick (ver lib/connections.ts) */
const isConnMeta = (k: string) => k === 'flick.connOwner' || k.startsWith('flick.conn.')
const allKeys = () => [...KEYS, ...Object.keys(localStorage).filter(isConnMeta), ...Object.keys(file).filter(isConnMeta)]

function snapshot(): Record<string, string> {
  const out: Record<string, string> = { ...file }
  for (const k of new Set(allKeys())) { const v = localStorage.getItem(k); if (v != null) out[k] = v; else delete out[k] }
  return out
}
const write = (data: Record<string, string>) => { file = data; return invoke('vault_write', { data: JSON.stringify(data) }) }

/** Ao abrir: o que faltar aqui vem do arquivo; o que só existir aqui vai para o arquivo. */
export async function restoreVault() {
  if (!isTauri) return
  try {
    const raw = await invoke<string | null>('vault_read')
    file = raw ? JSON.parse(raw) : {}
    const before = JSON.stringify(file)
    for (const k of KEYS) {
      const empty = localStorage.getItem(k) == null || localStorage.getItem(k) === '[]'
      if (empty && file[k] != null) localStorage.setItem(k, file[k])
    }
    for (const k of Object.keys(file).filter(isConnMeta)) if (localStorage.getItem(k) == null) localStorage.setItem(k, file[k])
    const now = snapshot()
    // modo dev: guarda uma cópia dos ajustes dele (uma vez) para o app instalado recuperar as regras
    if (import.meta.env.DEV && !now[DEV_SETTINGS]) { const s = localStorage.getItem('flick.settings'); if (s) now[DEV_SETTINGS] = s }
    if (JSON.stringify(now) !== before) await write(now)
  } catch (e) { console.warn('conexões: não consegui ler o arquivo', e) }
}

let timer: ReturnType<typeof setTimeout> | undefined
/** Chamado sempre que uma conexão muda. */
export function persistVault() {
  if (!isTauri) return
  clearTimeout(timer)
  timer = setTimeout(() => { void write(snapshot()).catch(() => {}) }, 300)
}

/** Regras do Gmail que existiam no modo dev e não existem mais (só uma vez). */
export async function takeDevRules(current: CustomRule[]): Promise<CustomRule[]> {
  if (!isTauri || import.meta.env.DEV || file[DEV_RULES_DONE] || !file[DEV_SETTINGS]) return []
  try {
    const dev = JSON.parse(file[DEV_SETTINGS]) as { rules?: CustomRule[] }
    const have = new Set(current.map((r) => r.id))
    const names = new Set(current.map((r) => r.name.trim().toLowerCase()))
    const lost = (dev.rules ?? []).filter((r) => r?.id && !have.has(r.id) && !names.has(r.name.trim().toLowerCase()))
    await write({ ...file, [DEV_RULES_DONE]: new Date().toISOString() })
    return lost
  } catch { return [] }
}

/** Arquivos de conexões de OUTRAS instalações do Flick neste PC (ver vault_find_others no Rust). */
export async function findOtherVaults(): Promise<{ folder: string; data: Record<string, string> }[]> {
  if (!isTauri) return []
  try {
    const found = await invoke<[string, string][]>('vault_find_others')
    return found.flatMap(([folder, text]) => { try { return [{ folder, data: JSON.parse(text) as Record<string, string> }] } catch { return [] } })
  } catch { return [] }
}
