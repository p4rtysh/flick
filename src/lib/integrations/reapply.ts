// Quando as regras mudam, confere de novo os prazos que vieram do Gmail.
import type { Item, Settings } from '../types'
import { detect, type MailInput } from './detector'
import { persistVault } from '../vault'

type Cached = { from: string; fromName: string; subject: string; body: string }
const K = 'flick.mailcache'

export function cacheMail(id: string, m: Cached) {
  try {
    const c: Record<string, Cached> = JSON.parse(localStorage.getItem(K) || '{}')
    c[id] = { ...m, body: m.body.slice(0, 3000) }
    const keys = Object.keys(c)
    for (const k of keys.slice(0, Math.max(0, keys.length - 600))) delete c[k] // guarda só os 600 mais recentes
    localStorage.setItem(K, JSON.stringify(c))
    persistVault()
  } catch { /* sem espaço: tudo bem, usa o que está no próprio prazo */ }
}
function readCache(): Record<string, Cached> {
  try { return JSON.parse(localStorage.getItem(K) || '{}') } catch { return {} }
}

/** Prazos do Gmail que as regras atuais mandariam ignorar (termo de "ignorar" ou retorno negativo). */
export function itemsToHide(items: Item[], s: Settings): Item[] {
  const cache = readCache()
  return items.filter((i) => {
    if (i.source !== 'gmail' || i.status !== 'pendente') return false
    const c = i.external_id ? cache[i.external_id] : undefined
    const mail: MailInput = {
      id: i.id, messageId: i.external_id ?? i.id, account: i.account ?? '', date: new Date(i.created_at),
      from: c?.from ?? '', fromName: c?.fromName ?? i.subtitle ?? '', subject: c?.subject ?? i.title,
      body: c?.body ?? (i.notes ?? '').replace(/^"|"$/g, ''),
    }
    const d = detect(mail, s)
    // só esconde quando a regra é explícita — falta de informação nunca apaga nada
    return !d.match && (d.reason === 'ignorado' || d.reason === 'retorno negativo')
  })
}
