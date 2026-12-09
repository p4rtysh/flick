// Qual Supabase este aparelho usa. Cada pessoa conecta o SEU (o app publicado não traz nenhum dentro).
// Guardado em flick.supabase (e no arquivo do app no PC, ver vault.ts). VITE_SUPABASE_* ainda vale para quem monta o próprio app.

export type CloudConfig = { url: string; key: string }
export const CLOUD_KEY = 'flick.supabase'
const CODE_PREFIX = 'flick1:'

export function readCloudConfig(ls: Pick<Storage, 'getItem'> = localStorage): CloudConfig | null {
  try {
    const raw = ls.getItem(CLOUD_KEY)
    if (raw) { const c = JSON.parse(raw) as CloudConfig; if (c?.url && c?.key) return c }
  } catch { /* */ }
  const url = import.meta.env?.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined
  return url && key ? { url, key } : null
}

export const normalizeUrl = (u: string) => {
  let s = u.trim().replace(/\/+$/, '')
  if (s && !/^https?:\/\//i.test(s)) s = 'https://' + s
  return s.replace(/\/(rest|auth)\/v1.*$/i, '')
}

/** papel escrito dentro de uma chave antiga (JWT): 'anon' ou 'service_role' */
function jwtRole(key: string): string | null {
  const part = key.split('.')[1]
  if (!part) return null
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='))
    return (JSON.parse(json) as { role?: string }).role ?? null
  } catch { return null }
}

/** Problema com o que a pessoa colou, ou null se parece certo. Nunca aceita a chave secreta. */
export function checkCloudInput(urlRaw: string, keyRaw: string): string | null {
  const url = normalizeUrl(urlRaw), key = keyRaw.trim()
  if (!url) return 'Cole o endereço do projeto (Project URL).'
  try { const u = new URL(url); if (u.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) return 'O endereço precisa começar com https://' } catch { return 'Esse endereço não parece certo. Ele é assim: https://abcdefgh.supabase.co' }
  if (!key) return 'Cole a chave pública (publishable ou anon).'
  if (/^sb_secret_/i.test(key) || jwtRole(key) === 'service_role')
    return 'Essa é a chave SECRETA. Ela dá acesso total ao banco e nunca deve ir para o app. Use a chave pública ("publishable" ou "anon").'
  if (!/^sb_publishable_/i.test(key) && jwtRole(key) !== 'anon') return 'Essa chave não parece a pública. Copie a "publishable" (ou a "anon") em Project Settings → API Keys.'
  return null
}

/** Código para levar a conexão a outro aparelho num colar só (endereço + chave PÚBLICA). */
export const cloudCode = (c: CloudConfig) => CODE_PREFIX + btoa(JSON.stringify({ u: c.url, k: c.key }))
export function parseCloudCode(raw: string): CloudConfig | null {
  const s = raw.trim()
  if (!s.startsWith(CODE_PREFIX)) return null
  try { const o = JSON.parse(atob(s.slice(CODE_PREFIX.length))) as { u?: string; k?: string }; return o.u && o.k ? { url: o.u, key: o.k } : null } catch { return null }
}

export type CloudTest = { ok: true } | { ok: false; error: string }
/** Confere se o projeto responde e se as tabelas do Flick existem. */
export async function testCloud(c: CloudConfig, fetcher: typeof fetch = fetch): Promise<CloudTest> {
  const h = { apikey: c.key, Authorization: `Bearer ${c.key}` }
  try {
    const auth = await fetcher(`${c.url}/auth/v1/settings`, { headers: h })
    if (isPaused(auth.status)) return { ok: false, error: PAUSED_TEXT }
    if (auth.status === 401 || auth.status === 403) return { ok: false, error: 'O Supabase recusou a chave. Confira se copiou a chave pública inteira.' }
    if (!auth.ok) return { ok: false, error: `O Supabase respondeu com erro (${auth.status}). Confira o endereço.` }
    const t = await fetcher(`${c.url}/rest/v1/items?select=id&limit=1`, { headers: h })
    if (t.status === 404 || t.status === 400) return { ok: false, error: 'Conectou, mas as tabelas do Flick não existem ainda. No Supabase, abra SQL Editor, cole o arquivo flick.sql (link na tela de conectar) e clique em Run.' }
    if (!t.ok && t.status !== 401) return { ok: false, error: `Conectou, mas não consegui ler as tabelas (${t.status}).` }
    return { ok: true }
  } catch { return { ok: false, error: 'Não consegui falar com esse endereço. Confira se está certo e se há internet.' } }
}

/** Troca o Supabase deste aparelho (null = voltar a usar só o aparelho) e recarrega o app. */
export function saveCloudConfig(c: CloudConfig | null, ls: Storage = localStorage) {
  if (c) ls.setItem(CLOUD_KEY, JSON.stringify({ url: normalizeUrl(c.url), key: c.key.trim() }))
  else ls.removeItem(CLOUD_KEY)
  ls.setItem('flick.mode', c ? 'cloud' : 'local')
}

// ------------------------------------------------------------------ Supabase "dormindo"
// Projetos grátis pausam depois de ~1 semana sem uso; pausado, o Supabase responde 540 (código próprio dele).
export const isPaused = (status: number) => status === 540
export const PAUSED_TEXT = 'Esse Supabase está pausado (projetos grátis dormem depois de 1 semana sem uso). Entre em supabase.com, abra o projeto e clique em "Restore".'
export type CloudHealth = 'ok' | 'paused' | 'unreachable' | 'offline'
/** Confere se o Supabase deste aparelho está acordado. "unreachable" = há internet, mas o endereço não responde. */
export async function cloudHealth(c: CloudConfig, fetcher: typeof fetch = fetch, online = typeof navigator === 'undefined' ? true : navigator.onLine): Promise<CloudHealth> {
  if (!online) return 'offline'
  try {
    const r = await fetcher(`${c.url}/auth/v1/settings`, { headers: { apikey: c.key, Authorization: `Bearer ${c.key}` } })
    return isPaused(r.status) ? 'paused' : 'ok'
  } catch { return 'unreachable' }
}
/** Página do projeto no painel do Supabase (onde fica o botão "Restore"). */
export function dashboardUrl(c: CloudConfig | null): string {
  const ref = c?.url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1]
  return ref ? `https://supabase.com/dashboard/project/${ref}` : 'https://supabase.com/dashboard/projects'
}
