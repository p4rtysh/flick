// Agenda por link .ics: qualquer calendário que ofereça um link de assinatura (Outlook, Apple/iCloud,
// Moodle, portais de faculdade...). Os eventos entram como os da Agenda do Google (source 'gcal'):
// repetições, "termina em" e eventos apagados saindo do Flick funcionam igual. A "conta" do prazo é `ics:<id>`.
import { persistVault } from '../vault'
import { http } from './http'
import { CAL_WINDOW_DAYS, parseIcs } from './calendar'
import type { ExternalItem } from '../types'

export type IcsLink = {
  id: string
  label: string
  url: string
  on: boolean
  lastSync: string | null
  lastError: string | null
}
export const ICS_KEY = 'flick.ics'
export const ICS_PREFIX = 'ics:'
export const icsAccount = (l: Pick<IcsLink, 'id'>) => ICS_PREFIX + l.id

export function loadIcs(): IcsLink[] {
  try { const v = JSON.parse(localStorage.getItem(ICS_KEY) || '[]'); return Array.isArray(v) ? v : [] } catch { return [] }
}
function save(list: IcsLink[]) {
  try { localStorage.setItem(ICS_KEY, JSON.stringify(list)) } catch { /* */ }
  persistVault()
}
export function saveIcs(link: IcsLink) {
  const all = loadIcs()
  save(all.some((x) => x.id === link.id) ? all.map((x) => (x.id === link.id ? link : x)) : [...all, link])
}
export const patchIcs = (id: string, patch: Partial<IcsLink>) => save(loadIcs().map((x) => (x.id === id ? { ...x, ...patch } : x)))
export const removeIcs = (id: string) => save(loadIcs().filter((x) => x.id !== id))

/** webcal:// (como a Apple e o Outlook mostram) vira https://. Devolve null se não for um link. */
export function normalizeIcsUrl(raw: string): string | null {
  let u = raw.trim()
  if (/^webcals?:\/\//i.test(u)) u = u.replace(/^webcals?:\/\//i, 'https://')
  try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.toString() : null } catch { return null }
}

/** Baixa e confere o link: é mesmo um calendário? Devolve o nome dele (se tiver) e quantos eventos vêm. */
export async function fetchIcs(url: string, account: string | null): Promise<{ name: string | null; items: ExternalItem[] }> {
  const res = await http(url)
  if (res.status === 404 || res.status === 410) throw new Error('link não encontrado (foi trocado ou apagado?)')
  if (res.status === 401 || res.status === 403) throw new Error('o calendário não deixou ler: confira se o link é o de assinatura/compartilhamento')
  if (!res.ok) throw new Error(`erro ${res.status} ao baixar o calendário`)
  const text = await res.text()
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('esse link não é de um calendário (.ics)')
  const from = new Date(Date.now() - 86_400_000), to = new Date(Date.now() + CAL_WINDOW_DAYS * 86_400_000)
  const name = text.match(/^X-WR-CALNAME:(.+)$/im)?.[1]?.trim() || null
  return { name, items: parseIcs(text, account, from, to) }
}

export async function syncIcs(l: IcsLink): Promise<ExternalItem[]> {
  return (await fetchIcs(l.url, icsAccount(l))).items
}
