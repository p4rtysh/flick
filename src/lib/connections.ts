// Conexões (contas Google, bancos do Notion, cache de e-mail) ficam no aparelho, não no Supabase.
// Por isso cada conta do Flick tem o seu "pacote": ao trocar de conta, o pacote de quem saiu é guardado
// e o de quem entrou volta. Sem isso, outra conta enxergava (e sincronizava!) os e-mails da conta anterior.
import { persistVault } from './vault'

export const CONN_KEYS = ['flick.google', 'flick.notion', 'flick.mailcache']
export const OWNER_KEY = 'flick.connOwner'
export const STASH_PREFIX = 'flick.conn.'
/** pacote de antes desta versão (não se sabe de qual conta era): a pessoa confirma no app */
const UNCLAIMED = 'sem-dono'
const stashKey = (owner: string) => STASH_PREFIX + owner

const isEmpty = (v: string | null) => v == null || v === '[]' || v === '{}' || v === 'null' || v === ''

/** Dono atual das conexões: id do usuário do Supabase, ou "local" no modo sem conta. */
export function switchConnectionsTo(owner: string, ls: Storage = localStorage): boolean {
  const cur = ls.getItem(OWNER_KEY)
  if (cur === owner) return false
  // guarda o pacote de quem estava
  if (CONN_KEYS.some((k) => !isEmpty(ls.getItem(k)))) {
    const pack: Record<string, string> = {}
    for (const k of CONN_KEYS) { const v = ls.getItem(k); if (!isEmpty(v)) pack[k] = v! }
    ls.setItem(stashKey(cur ?? UNCLAIMED), JSON.stringify(pack))
  }
  // traz o pacote de quem entrou (ou nada)
  for (const k of CONN_KEYS) ls.removeItem(k)
  const saved = ls.getItem(stashKey(owner))
  if (saved) {
    try { for (const [k, v] of Object.entries(JSON.parse(saved) as Record<string, string>)) if (CONN_KEYS.includes(k)) ls.setItem(k, v) } catch { /* pacote estragado: começa vazio */ }
    ls.removeItem(stashKey(owner))
  }
  ls.setItem(OWNER_KEY, owner)
  persistVault()
  return true
}

/** Conexões de antes da separação por conta, esperando a pessoa dizer de quem são. */
export function unclaimedSummary(ls: Storage = localStorage): { google: number; notion: number } | null {
  const raw = ls.getItem(stashKey(UNCLAIMED))
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as Record<string, string>
    const count = (v?: string) => { try { const x = v ? JSON.parse(v) : []; return Array.isArray(x) ? x.length : x ? 1 : 0 } catch { return 0 } }
    return { google: count(p['flick.google']), notion: count(p['flick.notion']) }
  } catch { return null }
}

/** "São minhas": junta as conexões sem dono às da conta atual (sem duplicar). */
export function claimUnclaimed(ls: Storage = localStorage) {
  const raw = ls.getItem(stashKey(UNCLAIMED))
  if (!raw) return
  try {
    const p = JSON.parse(raw) as Record<string, string>
    const merge = (k: string, id: string) => {
      if (!p[k]) return
      const mine = JSON.parse(ls.getItem(k) || '[]'), old = JSON.parse(p[k])
      const a = Array.isArray(mine) ? mine : [mine], b = Array.isArray(old) ? old : [old]
      const have = new Set(a.map((x: Record<string, unknown>) => x?.[id]))
      ls.setItem(k, JSON.stringify([...a, ...b.filter((x: Record<string, unknown>) => !have.has(x?.[id]))]))
    }
    merge('flick.google', 'email')
    merge('flick.notion', 'databaseId')
    if (p['flick.mailcache']) ls.setItem('flick.mailcache', JSON.stringify({ ...JSON.parse(p['flick.mailcache']), ...JSON.parse(ls.getItem('flick.mailcache') || '{}') }))
  } catch { /* não deu pra juntar: deixa como está */ return }
  ls.removeItem(stashKey(UNCLAIMED))
  persistVault()
}

/** "Não são desta conta": deixa guardadas para quando a conta certa entrar e confirmar. */
export function dismissUnclaimedFor(owner: string, ls: Storage = localStorage) {
  ls.setItem(`flick.connDismissed.${owner}`, '1')
}
export const dismissedFor = (owner: string, ls: Storage = localStorage) => ls.getItem(`flick.connDismissed.${owner}`) === '1'

/** Prazos que vieram de contas de e-mail/Agenda que NÃO estão conectadas nesta conta do Flick
 *  (ex.: sobras do bug de antes da separação por conta). */
export function orphanItems<T extends { source: string; account: string | null }>(items: T[], connectedEmails: string[]): T[] {
  const mine = new Set(connectedEmails.map((e) => e.toLowerCase()))
  return items.filter((i) => (i.source === 'gmail' || i.source === 'gcal') && !!i.account && !mine.has(i.account.toLowerCase()))
}
export const orphansDismissedFor = (owner: string, ls: Storage = localStorage) => ls.getItem(`flick.orphansDismissed.${owner}`) === '1'
export const dismissOrphansFor = (owner: string, ls: Storage = localStorage) => ls.setItem(`flick.orphansDismissed.${owner}`, '1')
